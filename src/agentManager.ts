import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import * as vscode from 'vscode';
import type { AgentState, PersistedAgent } from './types.js';
import { cancelWaitingTimer, cancelPermissionTimer } from './timerManager.js';
import { startFileWatching, readNewLines, ensureProjectScan } from './fileWatcher.js';
import { JSONL_POLL_INTERVAL_MS, TERMINAL_NAME_PREFIX, WORKSPACE_KEY_AGENTS, WORKSPACE_KEY_AGENT_SEATS } from './constants.js';
import { migrateAndLoadLayout } from './layoutPersistence.js';
import { agentLog } from './logBuffer.js';
import type { AgentProfile } from './profileManager.js';
import { matchProfile, matchProfileByOriginalName } from './profileManager.js';

export interface ProjectGroup {
	dirBasename: string;
	label: string;
	isWorkspaceRoot: boolean;
	fullPath: string;
}

export function getSourceFromProjectDir(projectDir: string): 'VS' | 'T' | 'WSL' | null {
	const dirName = path.basename(projectDir);
	if (dirName.startsWith('-mnt-')) return 'WSL';
	// Uppercase C- means launched from terminal (Claude CLI or + Agent button)
	if (dirName.startsWith('C-')) return 'T';
	// Lowercase c- means VS Code extension
	if (dirName.startsWith('c-')) return 'VS';
	return null;
}

/**
 * Extract meaningful path segments from an encoded project directory name.
 * Strips encoding prefixes (-mnt-c-, c--, C--) and splits on separators.
 * e.g. "-mnt-c-X-Files-Repos--Playground" → ["X","Files","Repos","Playground"]
 *      "c--X-Files-Repos--Playground" → ["X","Files","Repos","Playground"]
 */
function extractSegments(dirBasename: string): string[] {
	let cleaned = dirBasename;
	// Strip WSL prefix: -mnt-c- (or -mnt-d-, etc.)
	cleaned = cleaned.replace(/^-mnt-[a-zA-Z]-/, '');
	// Strip Windows drive prefix: c-- or C-- (uppercase or lowercase letter + --)
	cleaned = cleaned.replace(/^[a-zA-Z]--/, '');
	// Split on - but keep multi-char segments (-- was a separator for special chars like ~)
	return cleaned.split('-').filter(s => s.length > 0);
}

/**
 * Build project groups from all scanned directories.
 * Uses path segment matching to group alternate encodings (WSL/Windows/VS Code)
 * of the same workspace path together. Identifies child projects by comparing
 * segment counts against the workspace root.
 */
export function buildProjectGroups(allDirs: string[], workspacePath: string): ProjectGroup[] {
	if (allDirs.length === 0) return [];

	// Get workspace folder name (the human-readable name)
	const workspaceFolderName = path.basename(workspacePath).replace(/^~/, '');

	// Extract segments from workspace path for comparison
	const stripped = workspacePath
		.replace(/^\/mnt\/[a-zA-Z]\//, '')
		.replace(/^[a-zA-Z]:[\\\/]/, '')
		.replace(/\\/g, '/');
	const workspaceSegments = stripped.split('/').filter(s => s)
		.map(s => s.replace(/[^a-zA-Z0-9]/g, ''))
		.filter(s => s.length > 0);
	const workspaceSegCount = workspaceSegments.length;

	// Classify each directory
	const rawGroups: ProjectGroup[] = allDirs.map(fullPath => {
		const basename = path.basename(fullPath);
		const segs = extractSegments(basename);

		// If segment count matches workspace, it's an alternate encoding of the root
		if (segs.length <= workspaceSegCount) {
			return { dirBasename: basename, label: workspaceFolderName, isWorkspaceRoot: true, fullPath };
		}

		// If it has more segments, extract the suffix as the sub-project name
		const suffix = segs.slice(workspaceSegCount).join('-');
		return { dirBasename: basename, label: suffix || basename, isWorkspaceRoot: false, fullPath };
	});

	// Merge alternate encodings into the same group by label
	const seen = new Map<string, ProjectGroup>();
	for (const g of rawGroups) {
		if (!seen.has(g.label)) {
			seen.set(g.label, g);
		}
	}

	return Array.from(seen.values());
}

export function getProjectDirPath(cwd?: string): string | null {
	const workspacePath = cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (!workspacePath) return null;
	// Claude Code replaces :, \, /, and ~ (and possibly other special chars) with -
	const dirName = workspacePath.replace(/[:\\/~]/g, '-');
	const exactPath = path.join(os.homedir(), '.claude', 'projects', dirName);
	if (fs.existsSync(exactPath)) return exactPath;
	// Exact encoding didn't match — fall back to segment-based matching.
	// This handles encoding differences (WSL -mnt-c- vs VS Code c-- vs Terminal C--)
	// where the agent was started from a different context than the current workspace.
	const allPaths = getAllProjectDirPaths(cwd);
	if (allPaths.length > 0) return allPaths[0];
	// No match on disk yet — return the exact path so new agents can create it
	return exactPath;
}

/**
 * Get all project directories under ~/.claude/projects/ that match the current workspace.
 * Instead of guessing the exact encoding, we scan the actual directory and match
 * by key path segments (e.g., "X-Files", "Repos", "Playground").
 * This handles WSL (-mnt-c-), Windows (c--), and any encoding differences.
 */
export function getAllProjectDirPaths(cwd?: string): string[] {
	const workspacePath = cwd || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	if (!workspacePath) return [];

	const projectsBase = path.join(os.homedir(), '.claude', 'projects');
	if (!fs.existsSync(projectsBase)) return [];

	// Extract meaningful path segments for matching
	// /mnt/c/X-Files/Repos/~Playground → ["X-Files", "Repos", "Playground"]
	// C:\X-Files\Repos\~Playground → ["X-Files", "Repos", "Playground"]
	const stripped = workspacePath
		.replace(/^\/mnt\/[a-zA-Z]\//, '')   // strip WSL mount prefix
		.replace(/^[a-zA-Z]:[\\\/]/, '')      // strip Windows drive prefix
		.replace(/\\/g, '/');                  // normalize slashes
	const segments = stripped.split('/').filter(s => s);
	// Clean segments: strip ALL non-alphanumeric chars and lowercase.
	// Claude encodes spaces/hyphens/tildes as '-', so "Pay Medrock" → "PayMedrock"
	// and the dir name "Pay-Medrock" → "paymedrock". By collapsing both sides to
	// pure alphanumeric lowercase we match regardless of encoding differences.
	const cleanSegments = segments.map(s => s.replace(/[^a-zA-Z0-9]/g, '').toLowerCase()).filter(s => s.length > 0);

	if (cleanSegments.length === 0) return [];

	// Scan all directories and match by key segments appearing in order
	const existing: string[] = [];
	try {
		const dirs = fs.readdirSync(projectsBase);
		for (const dir of dirs) {
			const fullPath = path.join(projectsBase, dir);
			try {
				if (!fs.statSync(fullPath).isDirectory()) continue;
			} catch { continue; }

			// Collapse dir name to alphanumeric lowercase for matching
			const dirCollapsed = dir.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();

			// Check if all clean segments appear in the collapsed dir name in order
			// This matches: -mnt-c-X-Files-Repos--Playground, c--X-Files-Repos--Playground, etc.
			// and also: "Pay Medrock" workspace → "Pay-Medrock" in dir name
			let matched = true;
			let searchFrom = 0;
			for (const seg of cleanSegments) {
				const idx = dirCollapsed.indexOf(seg, searchFrom);
				if (idx === -1) {
					matched = false;
					break;
				}
				searchFrom = idx + seg.length;
			}

			// Include both exact matches AND subdirectory projects.
			// Team agents may /add-dir into subdirectories, creating JSONL files
			// in project dirs like Playground-Custom-Pixel-Agent-VS-Code-Extension
			// which should still be tracked by the parent Playground workspace.
			if (matched) {
				existing.push(fullPath);
			}
		}
	} catch { /* projects dir may not exist */ }

	return existing;
}

export function launchNewTerminal(
	nextAgentIdRef: { current: number },
	nextTerminalIndexRef: { current: number },
	agents: Map<number, AgentState>,
	activeAgentIdRef: { current: number | null },
	knownJsonlFiles: Set<string>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
	projectScanTimerRef: { current: ReturnType<typeof setInterval> | null },
	webviewRef: { current: vscode.Webview | undefined },
	persistAgents: () => void,
): void {
	const idx = nextTerminalIndexRef.current++;
	const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
	const terminal = vscode.window.createTerminal({
		name: `${TERMINAL_NAME_PREFIX} #${idx}`,
		cwd,
	});
	terminal.show();

	const sessionId = crypto.randomUUID();
	terminal.sendText(`claude --session-id ${sessionId}`);

	const projectDir = getProjectDirPath(cwd);
	if (!projectDir) {
		console.log(`[Pixel Agents] No project dir, cannot track agent`);
		return;
	}

	// Pre-register expected JSONL file so project scan won't treat it as a /clear file
	const expectedFile = path.join(projectDir, `${sessionId}.jsonl`);
	knownJsonlFiles.add(expectedFile);

	// Create agent immediately (before JSONL file exists)
	const id = nextAgentIdRef.current++;
	const source = getSourceFromProjectDir(projectDir);
	const agent: AgentState = {
		id,
		terminalRef: terminal,
		projectDir,
		jsonlFile: expectedFile,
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
		label: null,
		isUserRenamed: false,
		source,
		createdAt: Date.now(),
	};

	agents.set(id, agent);
	activeAgentIdRef.current = id;
	persistAgents();
	console.log(`[Pixel Agents] Agent ${id}: created for terminal ${terminal.name}`);
	agentLog('create', `Agent #${id} launched — terminal "${terminal.name}"`);
	webviewRef.current?.postMessage({ type: 'agentCreated', id });
	if (source) {
		webviewRef.current?.postMessage({ type: 'agentSource', id, source });
	}

	ensureProjectScan(
		projectDir, knownJsonlFiles, projectScanTimerRef, activeAgentIdRef,
		nextAgentIdRef, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers,
		webviewRef, persistAgents,
	);

	// Poll for the specific JSONL file to appear
	const pollTimer = setInterval(() => {
		try {
			if (fs.existsSync(agent.jsonlFile)) {
				console.log(`[Pixel Agents] Agent ${id}: found JSONL file ${path.basename(agent.jsonlFile)}`);
				clearInterval(pollTimer);
				jsonlPollTimers.delete(id);
				startFileWatching(id, agent.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef);
				readNewLines(id, agents, waitingTimers, permissionTimers, webviewRef);
			}
		} catch { /* file may not exist yet */ }
	}, JSONL_POLL_INTERVAL_MS);
	jsonlPollTimers.set(id, pollTimer);
}

export function removeAgent(
	agentId: number,
	agents: Map<number, AgentState>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
	persistAgents: () => void,
): void {
	const agent = agents.get(agentId);
	if (!agent) return;

	agentLog('remove', `Agent #${agentId} removed — ${agent.label || path.basename(agent.jsonlFile)}`);

	// Stop JSONL poll timer
	const jpTimer = jsonlPollTimers.get(agentId);
	if (jpTimer) { clearInterval(jpTimer); }
	jsonlPollTimers.delete(agentId);

	// Stop file watching
	fileWatchers.get(agentId)?.close();
	fileWatchers.delete(agentId);
	const pt = pollingTimers.get(agentId);
	if (pt) { clearInterval(pt); }
	pollingTimers.delete(agentId);

	// Cancel timers
	cancelWaitingTimer(agentId, waitingTimers);
	cancelPermissionTimer(agentId, permissionTimers);

	// Remove from maps
	agents.delete(agentId);
	persistAgents();
}

export function persistAgents(
	agents: Map<number, AgentState>,
	context: vscode.ExtensionContext,
): void {
	const persisted: PersistedAgent[] = [];
	for (const agent of agents.values()) {
		persisted.push({
			id: agent.id,
			terminalName: agent.terminalRef?.name ?? null,
			jsonlFile: agent.jsonlFile,
			projectDir: agent.projectDir,
			label: agent.label,
			isUserRenamed: agent.isUserRenamed,
			source: agent.source,
		});
	}
	context.workspaceState.update(WORKSPACE_KEY_AGENTS, persisted);
}

export function restoreAgents(
	context: vscode.ExtensionContext,
	nextAgentIdRef: { current: number },
	nextTerminalIndexRef: { current: number },
	agents: Map<number, AgentState>,
	knownJsonlFiles: Set<string>,
	fileWatchers: Map<number, fs.FSWatcher>,
	pollingTimers: Map<number, ReturnType<typeof setInterval>>,
	waitingTimers: Map<number, ReturnType<typeof setTimeout>>,
	permissionTimers: Map<number, ReturnType<typeof setTimeout>>,
	jsonlPollTimers: Map<number, ReturnType<typeof setInterval>>,
	projectScanTimerRef: { current: ReturnType<typeof setInterval> | null },
	activeAgentIdRef: { current: number | null },
	webviewRef: { current: vscode.Webview | undefined },
	doPersist: () => void,
): void {
	const persisted = context.workspaceState.get<PersistedAgent[]>(WORKSPACE_KEY_AGENTS, []);
	if (persisted.length === 0) return;

	const liveTerminals = vscode.window.terminals;
	let maxId = 0;
	let maxIdx = 0;
	let restoredProjectDir: string | null = null;

	for (const p of persisted) {
		// Try to find matching terminal, but allow headless agents (null terminal)
		const terminal = p.terminalName ? liveTerminals.find(t => t.name === p.terminalName) : null;
		// If the agent had a terminal name but the terminal is gone, skip it
		// (terminal-based agent whose terminal was closed)
		if (p.terminalName && !terminal) continue;

		const agent: AgentState = {
			id: p.id,
			terminalRef: terminal ?? null,
			projectDir: p.projectDir,
			jsonlFile: p.jsonlFile,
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
			label: p.isUserRenamed ? (p.label ?? null) : (readSessionName(p.jsonlFile) ?? p.label ?? null),
			isUserRenamed: p.isUserRenamed ?? false,
			source: p.source ?? getSourceFromProjectDir(p.projectDir),
			createdAt: Date.now(),
		};

		agents.set(p.id, agent);
		knownJsonlFiles.add(p.jsonlFile);
		console.log(`[Pixel Agents] Restored agent ${p.id} → terminal "${p.terminalName ?? '(headless)'}"`);
		agentLog('create', `Agent #${p.id} restored — ${p.terminalName ?? '(headless)'} — ${agent.label || path.basename(p.jsonlFile)}`);

		if (p.id > maxId) maxId = p.id;
		// Extract terminal index from name like "Claude Code #3"
		if (p.terminalName) {
			const match = p.terminalName.match(/#(\d+)$/);
			if (match) {
				const idx = parseInt(match[1], 10);
				if (idx > maxIdx) maxIdx = idx;
			}
		}

		restoredProjectDir = p.projectDir;

		// Start file watching if JSONL exists, skipping to end of file
		try {
			if (fs.existsSync(p.jsonlFile)) {
				const stat = fs.statSync(p.jsonlFile);
				agent.fileOffset = stat.size;
				startFileWatching(p.id, p.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef);
			} else {
				// Poll for the file to appear
				const pollTimer = setInterval(() => {
					try {
						if (fs.existsSync(agent.jsonlFile)) {
							console.log(`[Pixel Agents] Restored agent ${p.id}: found JSONL file`);
							clearInterval(pollTimer);
							jsonlPollTimers.delete(p.id);
							const stat = fs.statSync(agent.jsonlFile);
							agent.fileOffset = stat.size;
							startFileWatching(p.id, agent.jsonlFile, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers, webviewRef);
						}
					} catch { /* file may not exist yet */ }
				}, JSONL_POLL_INTERVAL_MS);
				jsonlPollTimers.set(p.id, pollTimer);
			}
		} catch { /* ignore errors during restore */ }
	}

	// Advance counters past restored IDs
	if (maxId >= nextAgentIdRef.current) {
		nextAgentIdRef.current = maxId + 1;
	}
	if (maxIdx >= nextTerminalIndexRef.current) {
		nextTerminalIndexRef.current = maxIdx + 1;
	}

	// Re-persist cleaned-up list (removes entries whose terminals are gone)
	doPersist();

	// Start project scan for /clear detection
	if (restoredProjectDir) {
		ensureProjectScan(
			restoredProjectDir, knownJsonlFiles, projectScanTimerRef, activeAgentIdRef,
			nextAgentIdRef, agents, fileWatchers, pollingTimers, waitingTimers, permissionTimers,
			webviewRef, doPersist,
		);
	}
}

export function sendExistingAgents(
	agents: Map<number, AgentState>,
	context: vscode.ExtensionContext,
	webviewRef: { current: vscode.Webview | undefined },
	profiles?: AgentProfile[],
): void {
	if (!webviewRef.current) return;
	const agentIds: number[] = [];
	for (const id of agents.keys()) {
		agentIds.push(id);
	}
	agentIds.sort((a, b) => a - b);

	// Include persisted palette/seatId from separate key
	const agentMeta = context.workspaceState.get<Record<string, { palette?: number; hueShift?: number; seatId?: string }>>(WORKSPACE_KEY_AGENT_SEATS, {});

	// Include label/source/activity from live agent state so webview can apply them
	// when characters are created (messages sent separately arrive before characters exist)
	const agentInfo: Record<number, { label?: string | null; source?: string | null; hasActiveTools?: boolean; isError?: boolean }> = {};
	for (const [id, agent] of agents) {
		let isError = false;
		try { fs.statSync(agent.jsonlFile); } catch { isError = true; }
		agentInfo[id] = {
			label: agent.label,
			source: agent.source,
			hasActiveTools: agent.activeToolStatuses.size > 0 || agent.isWaiting,
			isError,
		};

		// Apply profile preferences if agent has a label and matching profile
		if (profiles && agent.label) {
			// First try exact name match, then try originalName match for renamed agents
			let profile = matchProfile(profiles, agent.label);
			if (!profile && !agent.isUserRenamed) {
				// Agent has an auto-detected label — check if a profile remembers this as originalName
				profile = matchProfileByOriginalName(profiles, agent.label);
				if (profile) {
					// Apply the user-given name from the profile
					agent.label = profile.name;
					agent.isUserRenamed = true;
					agentInfo[id].label = profile.name;
				}
			}
			if (profile) {
				const meta = agentMeta[id] || {};
				// Only apply profile preferences if no workspace-specific override exists
				if (meta.palette === undefined) meta.palette = profile.preferredPalette;
				if (meta.hueShift === undefined) meta.hueShift = profile.preferredHueShift;
				if (meta.seatId === undefined && profile.preferredSeatId) meta.seatId = profile.preferredSeatId;
				(agentMeta as Record<number, typeof meta>)[id] = meta;
			}
		}
	}

	console.log(`[Pixel Agents] sendExistingAgents: agents=${JSON.stringify(agentIds)}, meta=${JSON.stringify(agentMeta)}`);

	webviewRef.current.postMessage({
		type: 'existingAgents',
		agents: agentIds,
		agentMeta,
		agentInfo,
	});

	sendCurrentAgentStatuses(agents, webviewRef.current);
}

export function sendCurrentAgentStatuses(
	agents: Map<number, AgentState>,
	webview: vscode.Webview | undefined,
): void {
	if (!webview) return;
	for (const [agentId, agent] of agents) {
		// Re-send active tools
		for (const [toolId, status] of agent.activeToolStatuses) {
			webview.postMessage({
				type: 'agentToolStart',
				id: agentId,
				toolId,
				status,
			});
		}
		// Re-send waiting status
		if (agent.isWaiting) {
			webview.postMessage({
				type: 'agentStatus',
				id: agentId,
				status: 'waiting',
			});
		}
		// Send label if available
		if (agent.label) {
			webview.postMessage({
				type: 'agentLabel',
				id: agentId,
				label: agent.label,
			});
		}
		// Send source if available
		if (agent.source) {
			webview.postMessage({
				type: 'agentSource',
				id: agentId,
				source: agent.source,
			});
		}
	}
}

export function sendLayout(
	context: vscode.ExtensionContext,
	webviewRef: { current: vscode.Webview | undefined },
	defaultLayout?: Record<string, unknown> | null,
): void {
	if (!webviewRef.current) return;
	const layout = migrateAndLoadLayout(context, defaultLayout);
	webviewRef.current.postMessage({
		type: 'layoutLoaded',
		layout,
	});
}

/**
 * Read a session name from a JSONL file.
 * Priority: customTitle (from /rename) > agentName (team sessions) > slug > first human message.
 *
 * The custom-title and agent-name records are small (~100 bytes) but can be buried
 * among massive assistant message records (10KB+). We scan backward through the file
 * in 64KB chunks to find them reliably.
 */
export function readSessionName(jsonlFile: string): string | null {
	try {
		const stat = fs.statSync(jsonlFile);
		if (stat.size === 0) return null;

		const fd = fs.openSync(jsonlFile, 'r');
		let bestName: string | null = null;
		let bestSlug: string | null = null;

		// Scan backward through the file in chunks to find name records.
		// custom-title and agent-name records are tiny but surrounded by huge messages.
		const CHUNK_SIZE = 65536;
		let offset = Math.max(0, stat.size - CHUNK_SIZE);
		let carry = ''; // leftover partial line from previous chunk

		// Scan up to 5 chunks (320KB) from the end
		for (let attempt = 0; attempt < 5 && offset >= 0; attempt++) {
			const readSize = Math.min(CHUNK_SIZE, stat.size - offset);
			const buf = Buffer.alloc(readSize);
			fs.readSync(fd, buf, 0, readSize, offset);
			const text = buf.toString('utf-8') + carry;
			const lines = text.split('\n');
			// First line may be partial (we jumped into the middle of a line)
			carry = lines.shift() || '';

			for (let i = lines.length - 1; i >= 0; i--) {
				const line = lines[i].trim();
				if (!line) continue;
				// Quick string check before expensive JSON.parse
				if (line.includes('"custom-title"') || line.includes('"agent-name"') || line.includes('"slug"')) {
					try {
						const record = JSON.parse(line);
						if (record.type === 'custom-title' && record.customTitle && typeof record.customTitle === 'string') {
							// custom-title from /rename — highest priority, use immediately
							fs.closeSync(fd);
							return record.customTitle;
						}
						if (record.type === 'agent-name' && record.agentName && typeof record.agentName === 'string') {
							if (!bestName) bestName = record.agentName;
						}
						if (!bestSlug && record.slug && typeof record.slug === 'string') {
							bestSlug = record.slug;
						}
					} catch { /* malformed line */ }
				}
			}

			// If we found an agent name, that's good enough
			if (bestName) break;

			// Move backward
			if (offset === 0) break;
			offset = Math.max(0, offset - CHUNK_SIZE);
		}

		fs.closeSync(fd);

		if (bestName) return bestName;
		if (bestSlug) return bestSlug;

		// Fallback: read head for first human message
		const headSize = Math.min(stat.size, 8192);
		const headBuf = Buffer.alloc(headSize);
		const fd2 = fs.openSync(jsonlFile, 'r');
		fs.readSync(fd2, headBuf, 0, headSize, 0);
		fs.closeSync(fd2);

		const headText = headBuf.toString('utf-8');
		const headLines = headText.split('\n').filter(l => l.trim());

		for (const line of headLines) {
			try {
				const record = JSON.parse(line);
				if (record.type === 'custom-title' && record.customTitle && typeof record.customTitle === 'string') {
					return record.customTitle;
				}
				if (record.agentName && typeof record.agentName === 'string') {
					return record.agentName;
				}
				if (record.slug && typeof record.slug === 'string') {
					return record.slug;
				}
				// First human text message
				if (record.type === 'user') {
					const content = record.message?.content;
					if (typeof content === 'string' && content.trim()) {
						const t = content.trim();
						return t.length > 30 ? t.slice(0, 30) + '…' : t;
					}
					if (Array.isArray(content)) {
						for (const block of content) {
							if (block.type === 'text' && typeof block.text === 'string' && block.text.trim()) {
								const t = block.text.trim();
								return t.length > 30 ? t.slice(0, 30) + '…' : t;
							}
						}
					}
				}
			} catch { /* malformed line */ }
		}
	} catch { /* file read error */ }
	return null;
}
