import * as fs from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import type { AgentState } from './types.js';
import { cancelWaitingTimer, cancelPermissionTimer, clearAgentActivity } from './timerManager.js';
import { processTranscriptLine } from './transcriptParser.js';
import { FILE_WATCHER_POLL_INTERVAL_MS, PROJECT_SCAN_INTERVAL_MS } from './constants.js';
import { getAllProjectDirPaths, readSessionName, getSourceFromProjectDir } from './agentManager.js';
import { agentLog } from './logBuffer.js';

/** Max age in ms for a JSONL file to be considered "active" (5 minutes) */
const STALE_AGENT_THRESHOLD_MS = 5 * 60 * 1000;

export function startFileWatching(
	agentId: number,
	filePath: string,
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
): void {
	// Primary: fs.watch
	try {
		const watcher = fs.watch(filePath, () => {
			readNewLines(agentId, agents, waitingTimers, permissionTimers, webviewRef);
		});
		fileWatchers.set(agentId, watcher);
	} catch (e) {
		console.log(`[Pixel Agents] fs.watch failed for agent ${agentId}: ${e}`);
	}

	// Backup: poll every 2s
	const interval = setInterval(() => {
		if (!agents.has(agentId)) { clearInterval(interval); return; }
		readNewLines(agentId, agents, waitingTimers, permissionTimers, webviewRef);
	}, FILE_WATCHER_POLL_INTERVAL_MS);
	pollingTimers.set(agentId, interval);
}

export function readNewLines(
	agentId: number,
	agents: Map<number, AgentState>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
): void {
	const agent = agents.get(agentId);
	if (!agent) return;
	try {
		const stat = fs.statSync(agent.jsonlFile);
		if (stat.size <= agent.fileOffset) return;

		const buf = Buffer.alloc(stat.size - agent.fileOffset);
		const fd = fs.openSync(agent.jsonlFile, 'r');
		fs.readSync(fd, buf, 0, buf.length, agent.fileOffset);
		fs.closeSync(fd);
		agent.fileOffset = stat.size;

		const text = agent.lineBuffer + buf.toString('utf-8');
		const lines = text.split('\n');
		agent.lineBuffer = lines.pop() || '';

		const hasLines = lines.some(l => l.trim());
		if (hasLines) {
			// New data arriving — cancel timers (data flowing means agent is still active)
			cancelWaitingTimer(agentId, waitingTimers);
			cancelPermissionTimer(agentId, permissionTimers);
			if (agent.permissionSent) {
				agent.permissionSent = false;
				webviewRef.current?.postMessage({ type: 'agentToolPermissionClear', id: agentId });
			}
		}

		for (const line of lines) {
			if (!line.trim()) continue;
			processTranscriptLine(agentId, line, agents, waitingTimers, permissionTimers, webviewRef);
		}
	} catch (e) {
		console.log(`[Pixel Agents] Read error for agent ${agentId}: ${e}`);
	}
}

export function ensureProjectScan(
	projectDir: string,
	knownJsonlFiles: Set<string>,
	projectScanTimerRef: { current: ReturnType<typeof setInterval> | null },
	activeAgentIdRef: { current: number | null },
	nextAgentIdRef: { current: number },
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	if (projectScanTimerRef.current) return;

	// Get all alt-encoded project directories (WSL + Windows encodings)
	const allDirs = getAllProjectDirPaths();
	// Always include the explicitly passed projectDir
	if (!allDirs.includes(projectDir)) {
		allDirs.push(projectDir);
	}

	// Seed with all existing JSONL files across all dirs
	for (const dir of allDirs) {
		try {
			const files = fs.readdirSync(dir)
				.filter(f => f.endsWith('.jsonl'))
				.map(f => path.join(dir, f));
			for (const f of files) {
				knownJsonlFiles.add(f);
			}
		} catch { /* dir may not exist yet */ }
	}

	// Create headless agents for recently-active sessions that already exist
	for (const dir of allDirs) {
		try {
			const files = fs.readdirSync(dir)
				.filter(f => f.endsWith('.jsonl'))
				.map(f => path.join(dir, f));
			for (const f of files) {
				// Skip if already tracked by an existing agent
				// Compare by basename since the same UUID file can appear under different path encodings
				const fBasename = path.basename(f);
				let alreadyTracked = false;
				for (const agent of agents.values()) {
					if (path.basename(agent.jsonlFile) === fBasename) {
						alreadyTracked = true;
						break;
					}
				}
				if (alreadyTracked) continue;

				// Check if recently active
				try {
					const stat = fs.statSync(f);
					if ((Date.now() - stat.mtimeMs) < STALE_AGENT_THRESHOLD_MS) {
						createHeadlessAgent(f, dir, nextAgentIdRef, agents, activeAgentIdRef,
							fileWatchers, pollingTimers, waitingTimers, permissionTimers,
							webviewRef, persistAgents);
					}
				} catch { /* ignore */ }
			}
		} catch { /* dir may not exist */ }
	}

	projectScanTimerRef.current = setInterval(() => {
		// Scan all alt-encoded directories
		for (const dir of allDirs) {
			scanForNewJsonlFiles(
				dir, knownJsonlFiles, activeAgentIdRef, nextAgentIdRef,
				agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers,
				webviewRef, persistAgents,
			);
		}
		// Clean up stale headless agents (pass knownJsonlFiles so removed agents can be re-detected)
		cleanupStaleAgents(agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef, persistAgents, knownJsonlFiles);
	}, PROJECT_SCAN_INTERVAL_MS);
}

function scanForNewJsonlFiles(
	projectDir: string,
	knownJsonlFiles: Set<string>,
	activeAgentIdRef: { current: number | null },
	nextAgentIdRef: { current: number },
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	let files: string[];
	try {
		files = fs.readdirSync(projectDir)
			.filter(f => f.endsWith('.jsonl'))
			.map(f => path.join(projectDir, f));
	} catch { return; }

	for (const file of files) {
		if (!knownJsonlFiles.has(file)) {
			knownJsonlFiles.add(file);

			// Check if this file is already tracked by an existing agent
			// Compare by basename since the same UUID file can appear under different path encodings
			const fileBasename = path.basename(file);
			let alreadyTracked = false;
			for (const agent of agents.values()) {
				if (path.basename(agent.jsonlFile) === fileBasename) {
					alreadyTracked = true;
					break;
				}
			}
			if (alreadyTracked) continue;

			// Check if the file is recently active (modified within threshold)
			let isActive = false;
			try {
				const stat = fs.statSync(file);
				isActive = (Date.now() - stat.mtimeMs) < STALE_AGENT_THRESHOLD_MS;
			} catch { continue; }

			// Determine if this is a /clear (active agent's file went stale)
			// vs a genuinely new agent (e.g., team teammate spawned in tmux)
			let isClearReassignment = false;
			if (activeAgentIdRef.current !== null) {
				const activeAgent = agents.get(activeAgentIdRef.current);
				// Only treat as /clear if:
				// 1. The active agent has a terminal (VS Code terminal, not headless)
				// 2. The new file is in the same project directory as the active agent
				if (activeAgent && activeAgent.terminalRef && activeAgent.projectDir === projectDir) {
					try {
						const activeStat = fs.statSync(activeAgent.jsonlFile);
						// If the active agent's JSONL hasn't been written to recently,
						// this is likely a /clear — reassign the agent to the new file
						const staleMs = Date.now() - activeStat.mtimeMs;
						if (staleMs > 5000) {
							isClearReassignment = true;
						}
					} catch {
						// Active agent's file doesn't exist — likely a /clear
						isClearReassignment = true;
					}
				}
			}

			if (isClearReassignment && activeAgentIdRef.current !== null) {
				console.log(`[Pixel Agents] New JSONL detected: ${path.basename(file)}, reassigning to agent ${activeAgentIdRef.current} (/clear)`);
			agentLog('reassign', `Agent #${activeAgentIdRef.current} reassigned (/clear) → ${path.basename(file)}`);
				reassignAgentToFile(
					activeAgentIdRef.current, file,
					agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers,
					webviewRef, persistAgents,
				);
			} else {
				// New agent — create headless if file is recently active
				if (isActive) {
					createHeadlessAgent(
						file, projectDir,
						nextAgentIdRef, agents, activeAgentIdRef,
						fileWatchers, pollingTimers, waitingTimers, permissionTimers,
						webviewRef, persistAgents,
					);
				}
			}
		}
	}
}

function adoptTerminalForFile(
	terminal: vscode.Terminal,
	jsonlFile: string,
	projectDir: string,
	nextAgentIdRef: { current: number },
	agents: Map<number, AgentState>,
	activeAgentIdRef: { current: number | null },
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	const id = nextAgentIdRef.current++;
	const label = readSessionName(jsonlFile);
	const source = getSourceFromProjectDir(projectDir);
	const agent: AgentState = {
		id,
		terminalRef: terminal,
		projectDir,
		jsonlFile,
		fileOffset: 0,
		lineBuffer: '',
		activeToolIds: new Set(),
		activeToolStatuses: new Map(),
		activeToolNames: new Map(),
		activeSubagentToolIds: new Map(),
		activeSubagentToolNames: new Map(),
		isWaiting: false,
		permissionSent: false,
		hadToolsInTurn: false,
		label,
		isUserRenamed: false,
		source,
		createdAt: Date.now(),
	};

	agents.set(id, agent);
	activeAgentIdRef.current = id;
	persistAgents();

	console.log(`[Pixel Agents] Agent ${id}: adopted terminal "${terminal.name}" for ${path.basename(jsonlFile)} (label: ${label})`);
	agentLog('create', `Agent #${id} adopted terminal "${terminal.name}" — ${label || path.basename(jsonlFile)}`);
	webviewRef.current?.postMessage({ type: 'agentCreated', id });
	if (label) {
		webviewRef.current?.postMessage({ type: 'agentLabel', id, label });
	}
	if (source) {
		webviewRef.current?.postMessage({ type: 'agentSource', id, source });
	}

	startFileWatching(id, jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef);
	readNewLines(id, agents, waitingTimers, permissionTimers, webviewRef);
}

/** Create a headless agent (no terminal) for an active JSONL session */
function createHeadlessAgent(
	jsonlFile: string,
	projectDir: string,
	nextAgentIdRef: { current: number },
	agents: Map<number, AgentState>,
	activeAgentIdRef: { current: number | null },
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	// Deduplication: skip if any existing agent already tracks this JSONL file
	// Compare by basename since the same UUID file can appear under different path encodings
	const jsonlBasename = path.basename(jsonlFile);
	for (const agent of agents.values()) {
		if (path.basename(agent.jsonlFile) === jsonlBasename) {
			console.log(`[Pixel Agents] Skipping duplicate headless agent for ${jsonlBasename} (already tracked by agent ${agent.id})`);
			return;
		}
	}

	const id = nextAgentIdRef.current++;
	const label = readSessionName(jsonlFile);
	const source = getSourceFromProjectDir(projectDir);
	const agent: AgentState = {
		id,
		terminalRef: null,
		projectDir,
		jsonlFile,
		fileOffset: 0,
		lineBuffer: '',
		activeToolIds: new Set(),
		activeToolStatuses: new Map(),
		activeToolNames: new Map(),
		activeSubagentToolIds: new Map(),
		activeSubagentToolNames: new Map(),
		isWaiting: false,
		permissionSent: false,
		hadToolsInTurn: false,
		label,
		isUserRenamed: false,
		source,
		createdAt: Date.now(),
	};

	// Skip to end of file so we only track new activity
	try {
		const stat = fs.statSync(jsonlFile);
		agent.fileOffset = stat.size;
	} catch { /* ignore */ }

	agents.set(id, agent);
	persistAgents();

	console.log(`[Pixel Agents] Agent ${id}: created headless for ${path.basename(jsonlFile)} (label: ${label})`);
	agentLog('create', `Agent #${id} created (headless) — ${label || path.basename(jsonlFile)}`);
	webviewRef.current?.postMessage({ type: 'agentCreated', id });
	if (label) {
		webviewRef.current?.postMessage({ type: 'agentLabel', id, label });
	}
	if (source) {
		webviewRef.current?.postMessage({ type: 'agentSource', id, source });
	}
	// Headless agents start idle — no tools running, skipped to end of file.
	// Without this, the character defaults to isActive=true and shows "working..."
	webviewRef.current?.postMessage({ type: 'agentStatus', id, status: 'idle' });

	startFileWatching(id, jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef);
}

/** Min age in ms before a headless agent can be cleaned up (protects newly created agents) */
const CLEANUP_GRACE_PERIOD_MS = 60 * 1000;

/** Remove headless agents whose JSONL files haven't been modified recently */
function cleanupStaleAgents(
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
	knownJsonlFiles: Set<string>,
): void {
	const now = Date.now();
	const toRemove: number[] = [];

	for (const [agentId, agent] of agents) {
		// Only clean up headless agents (agents with terminals are managed by terminal lifecycle)
		if (agent.terminalRef) continue;

		// Don't clean up agents that were just created (grace period)
		const agentAge = now - agent.createdAt;
		if (agentAge < CLEANUP_GRACE_PERIOD_MS) continue;

		try {
			const stat = fs.statSync(agent.jsonlFile);
			if (now - stat.mtimeMs > STALE_AGENT_THRESHOLD_MS) {
				console.log(`[Pixel Agents] Agent ${agentId} stale: file ${path.basename(agent.jsonlFile)} last modified ${Math.round((now - stat.mtimeMs) / 1000)}s ago`);
				toRemove.push(agentId);
			}
		} catch (e) {
			// File doesn't exist or can't be accessed — remove agent
			console.log(`[Pixel Agents] Agent ${agentId} cleanup: can't stat ${agent.jsonlFile}: ${e}`);
			toRemove.push(agentId);
		}
	}

	for (const agentId of toRemove) {
		const agent = agents.get(agentId);
		console.log(`[Pixel Agents] Removing stale headless agent ${agentId}`);
		agentLog('remove', `Agent #${agentId} removed (stale headless) — ${agent?.label || path.basename(agent?.jsonlFile || '')}`);

		// Remove from knownJsonlFiles so scanForNewJsonlFiles can re-detect
		// this file if it becomes active again (new writes)
		if (agent) {
			knownJsonlFiles.delete(agent.jsonlFile);
		}

		// Stop file watching
		fileWatchers.get(agentId)?.close();
		fileWatchers.delete(agentId);
		const pt = pollingTimers.get(agentId);
		if (pt) clearInterval(pt);
		pollingTimers.delete(agentId);

		// Cancel timers
		cancelWaitingTimer(agentId, waitingTimers);
		cancelPermissionTimer(agentId, permissionTimers);

		agents.delete(agentId);
		webviewRef.current?.postMessage({ type: 'agentClosed', id: agentId });
	}

	if (toRemove.length > 0) {
		persistAgents();
	}
}

export function reassignAgentToFile(
	agentId: number,
	newFilePath: string,
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	const agent = agents.get(agentId);
	if (!agent) return;

	// Stop old file watching
	fileWatchers.get(agentId)?.close();
	fileWatchers.delete(agentId);
	const pt = pollingTimers.get(agentId);
	if (pt) { clearInterval(pt); }
	pollingTimers.delete(agentId);

	// Clear activity
	cancelWaitingTimer(agentId, waitingTimers);
	cancelPermissionTimer(agentId, permissionTimers);
	clearAgentActivity(agent, agentId, permissionTimers, webviewRef);

	// Swap to new file
	agent.jsonlFile = newFilePath;
	agent.fileOffset = 0;
	agent.lineBuffer = '';

	// Try to read a label for the new session
	const label = readSessionName(newFilePath);
	if (label) {
		agent.label = label;
		webviewRef.current?.postMessage({ type: 'agentLabel', id: agentId, label });
	}

	persistAgents();

	// Start watching new file
	startFileWatching(agentId, newFilePath, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef);
	readNewLines(agentId, agents, waitingTimers, permissionTimers, webviewRef);
}

/** Manual refresh: re-scan for untracked agents + update names on existing agents + deduplicate */
export function manualRefreshAgents(
	knownJsonlFiles: Set<string>,
	nextAgentIdRef: { current: number },
	agents: Map<number, AgentState>,
	activeAgentIdRef: { current: number | null },
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	// 1. Refresh names on all existing agents
	let namesUpdated = 0;
	for (const [id, agent] of agents) {
		if (agent.isUserRenamed) continue;
		try {
			const freshName = readSessionName(agent.jsonlFile);
			if (freshName && freshName !== agent.label) {
				agent.label = freshName;
				webviewRef.current?.postMessage({ type: 'agentLabel', id, label: freshName });
				namesUpdated++;
			}
		} catch { /* ignore */ }
	}

	// 2. Deduplicate: remove agents that share the same JSONL file basename (keep lowest ID)
	// Using basename since the same UUID file can appear under different path encodings
	const seenFiles = new Map<string, number>(); // jsonlBasename → agent ID (lowest)
	const dupeIds: number[] = [];
	for (const [id, agent] of agents) {
		const basename = path.basename(agent.jsonlFile);
		const existing = seenFiles.get(basename);
		if (existing !== undefined) {
			// Keep the lower ID, mark the higher as duplicate
			const keepId = Math.min(existing, id);
			const removeId = Math.max(existing, id);
			seenFiles.set(basename, keepId);
			dupeIds.push(removeId);
		} else {
			seenFiles.set(basename, id);
		}
	}
	for (const dupeId of dupeIds) {
		console.log(`[Pixel Agents] Removing duplicate agent ${dupeId}`);
		fileWatchers.get(dupeId)?.close();
		fileWatchers.delete(dupeId);
		const pt = pollingTimers.get(dupeId);
		if (pt) clearInterval(pt);
		pollingTimers.delete(dupeId);
		cancelWaitingTimer(dupeId, waitingTimers);
		cancelPermissionTimer(dupeId, permissionTimers);
		agents.delete(dupeId);
		webviewRef.current?.postMessage({ type: 'agentClosed', id: dupeId });
	}

	// 3. Scan for new untracked active JSONL files
	const allDirs = getAllProjectDirPaths();
	let created = 0;

	for (const dir of allDirs) {
		let files: string[];
		try {
			files = fs.readdirSync(dir)
				.filter(f => f.endsWith('.jsonl'))
				.map(f => path.join(dir, f));
		} catch { continue; }

		for (const file of files) {
			// Skip if already tracked by an existing agent
			// Compare by basename since the same UUID file can appear under different path encodings
			const manualBasename = path.basename(file);
			let alreadyTracked = false;
			for (const agent of agents.values()) {
				if (path.basename(agent.jsonlFile) === manualBasename) {
					alreadyTracked = true;
					break;
				}
			}
			if (alreadyTracked) continue;

			// Check if recently active
			try {
				const stat = fs.statSync(file);
				if ((Date.now() - stat.mtimeMs) < STALE_AGENT_THRESHOLD_MS) {
					knownJsonlFiles.add(file);
					createHeadlessAgent(
						file, dir,
						nextAgentIdRef, agents, activeAgentIdRef,
						fileWatchers, pollingTimers, waitingTimers, permissionTimers,
						webviewRef, persistAgents,
					);
					created++;
				}
			} catch { /* ignore */ }
		}
	}

	if (dupeIds.length > 0 || namesUpdated > 0) {
		persistAgents();
	}
	console.log(`[Pixel Agents] Manual refresh: ${created} new agents, ${namesUpdated} names updated, ${dupeIds.length} duplicates removed`);
}
