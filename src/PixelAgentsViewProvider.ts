import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import type { AgentState } from './types.js';
import {
	launchNewTerminal,
	removeAgent,
	restoreAgents,
	persistAgents,
	sendExistingAgents,
	sendCurrentAgentStatuses,
	sendLayout,
	getProjectDirPath,
	getAllProjectDirPaths,
	buildProjectGroups,
} from './agentManager.js';
import { ensureProjectScan, manualRefreshAgents } from './fileWatcher.js';
import { loadFurnitureAssets, sendAssetsToWebview, loadFloorTiles, sendFloorTilesToWebview, loadWallTiles, sendWallTilesToWebview, loadCharacterSprites, sendCharacterSpritesToWebview, loadDefaultLayout } from './assetLoader.js';
import { WORKSPACE_KEY_AGENT_SEATS, GLOBAL_KEY_SOUND_ENABLED, GLOBAL_KEY_ALERT_SETTINGS, GLOBAL_KEY_PINNED_AGENTS, GLOBAL_KEY_AMBIANCE_SETTINGS, GLOBAL_KEY_MINIMAP_ENABLED, GLOBAL_KEY_SERVER_ENABLED, DEFAULT_SERVER_PORT, MAX_SERVER_PORT, COMMAND_COPY_SERVER_URL } from './constants.js';
import { PixelAgentServer } from './httpServer.js';
import { loadProfiles, saveProfiles, matchProfile, matchProfileByOriginalName, createProfile, updateProfileStats, deleteProfile } from './profileManager.js';
import type { AgentProfile } from './profileManager.js';
import { writeLayoutToFile, readLayoutFromFile, watchLayoutFile } from './layoutPersistence.js';
import type { LayoutWatcher } from './layoutPersistence.js';
import { loadRoomSystem, saveRoomSystem, createRoom as createRoomFn, deleteRoom as deleteRoomFn, renameRoom as renameRoomFn, getRoom, setAgentRoom } from './roomManager.js';
import type { RoomSystem } from './roomManager.js';
import { agentLog, getLogs } from './logBuffer.js';
import { registerServer, unregisterServer, updateTunnelUrl, readRegistry } from './serverRegistry.js';

export class PixelAgentsViewProvider implements vscode.WebviewViewProvider {
	nextAgentId = { current: 1 };
	nextTerminalIndex = { current: 1 };
	agents = new Map<number, AgentState>();
	webviewView: vscode.WebviewView | undefined;

	// Per-agent timers
	fileWatchers = new Map<number, fs.FSWatcher>();
	pollingTimers = new Map<number, ReturnType<typeof setInterval>>();
	waitingTimers = new Map<number, ReturnType<typeof setTimeout>>();
	jsonlPollTimers = new Map<number, ReturnType<typeof setInterval>>();
	permissionTimers = new Map<number, ReturnType<typeof setTimeout>>();

	// /clear detection: project-level scan for new JSONL files
	activeAgentId = { current: null as number | null };
	knownJsonlFiles = new Set<string>();
	projectScanTimer = { current: null as ReturnType<typeof setInterval> | null };

	// Bundled default layout (loaded from assets/default-layout.json)
	defaultLayout: Record<string, unknown> | null = null;

	// Cross-window layout sync
	layoutWatcher: LayoutWatcher | null = null;

	// Agent visibility (hidden agents still tracked, just not shown in webview)
	hiddenAgentIds = new Set<number>();

	// Ref object so closures always access the latest webview (survives webview recreation)
	webviewRef: { current: vscode.Webview | undefined } = { current: undefined };

	// Localhost HTTP server for multi-device viewing
	server: PixelAgentServer | null = null;
	serverStatusBar: vscode.StatusBarItem | null = null;
	serverTunnelUrl: string | null = null;

	// Persistent agent profiles
	profiles: AgentProfile[] = [];

	// Multi-room system
	roomSystem: RoomSystem | null = null;

	constructor(private readonly context: vscode.ExtensionContext) {}

	private get extensionUri(): vscode.Uri {
		return this.context.extensionUri;
	}

	private get webview(): vscode.Webview | undefined {
		return this.webviewRef.current;
	}

	private persistAgents = (): void => {
		persistAgents(this.agents, this.context);
	};

	resolveWebviewView(webviewView: vscode.WebviewView) {
		this.webviewView = webviewView;
		// Wrap the webview in a proxy that also broadcasts to the HTTP server
		const realWebview = webviewView.webview;
		const serverRef = () => this.server;
		this.webviewRef.current = new Proxy(realWebview, {
			get(target, prop, receiver) {
				if (prop === 'postMessage') {
					return (msg: unknown) => {
						target.postMessage(msg);
						serverRef()?.broadcast(msg as object);
					};
				}
				return Reflect.get(target, prop, receiver);
			},
		}) as vscode.Webview;
		webviewView.webview.options = { enableScripts: true };
		webviewView.webview.html = getWebviewContent(webviewView.webview, this.extensionUri);

		webviewView.webview.onDidReceiveMessage(async (message) => {
			await this.handleWebviewMessage(message);
		});

		vscode.window.onDidChangeActiveTerminal((terminal) => {
			this.activeAgentId.current = null;
			if (!terminal) return;
			for (const [id, agent] of this.agents) {
				if (agent.terminalRef === terminal) {
					this.activeAgentId.current = id;
					webviewView.webview.postMessage({ type: 'agentSelected', id });
					break;
				}
			}
		});

		vscode.window.onDidCloseTerminal((closed) => {
			for (const [id, agent] of this.agents) {
				if (agent.terminalRef === closed) {
					if (this.activeAgentId.current === id) {
						this.activeAgentId.current = null;
					}
					this.updateAgentProfile(agent);
					removeAgent(
						id, this.agents,
						this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
						this.jsonlPollTimers, this.persistAgents,
					);
					webviewView.webview.postMessage({ type: 'agentClosed', id });
				}
			}
		});
	}

	/** Handle messages from webview or HTTP browser clients */
	async handleWebviewMessage(message: Record<string, unknown>): Promise<void> {
		if (message.type === 'openClaude') {
			launchNewTerminal(
				this.nextAgentId, this.nextTerminalIndex,
				this.agents, this.activeAgentId, this.knownJsonlFiles,
				this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
				this.jsonlPollTimers, this.projectScanTimer,
				this.webviewRef, this.persistAgents,
			);
		} else if (message.type === 'focusAgent') {
			const agent = this.agents.get(message.id as number);
			if (agent?.terminalRef) {
				agent.terminalRef.show();
			}
		} else if (message.type === 'closeAgent') {
			const agent = this.agents.get(message.id as number);
			if (agent?.terminalRef) {
				agent.terminalRef.dispose();
			}
		} else if (message.type === 'saveAgentSeats') {
			console.log(`[Pixel Agents] saveAgentSeats:`, JSON.stringify(message.seats));
			this.context.workspaceState.update(WORKSPACE_KEY_AGENT_SEATS, message.seats);
		} else if (message.type === 'saveLayout') {
			this.layoutWatcher?.markOwnWrite();
			writeLayoutToFile(message.layout as Record<string, unknown>);
			if (this.roomSystem) {
				const activeRoom = getRoom(this.roomSystem, this.roomSystem.activeRoomId);
				if (activeRoom) {
					activeRoom.layout = message.layout as Record<string, unknown>;
					saveRoomSystem(this.roomSystem);
				}
			}
		} else if (message.type === 'setSoundEnabled') {
			this.context.globalState.update(GLOBAL_KEY_SOUND_ENABLED, message.enabled);
		} else if (message.type === 'saveAlertSettings') {
			this.context.globalState.update(GLOBAL_KEY_ALERT_SETTINGS, message.settings);
		} else if (message.type === 'savePinnedAgents') {
			this.context.globalState.update(GLOBAL_KEY_PINNED_AGENTS, message.pinnedIds);
		} else if (message.type === 'saveAmbianceSettings') {
			this.context.globalState.update(GLOBAL_KEY_AMBIANCE_SETTINGS, message.settings);
		} else if (message.type === 'saveMinimapEnabled') {
			this.context.globalState.update(GLOBAL_KEY_MINIMAP_ENABLED, message.enabled);
		} else if (message.type === 'toggleServer') {
			this.toggleServer();
		} else if (message.type === 'requestProfiles') {
			this.profiles = loadProfiles();
			this.webview?.postMessage({ type: 'profilesLoaded', profiles: this.profiles });
		} else if (message.type === 'deleteProfile') {
			this.profiles = deleteProfile(this.profiles, message.profileId as string);
			saveProfiles(this.profiles);
			this.webview?.postMessage({ type: 'profilesLoaded', profiles: this.profiles });
		} else if (message.type === 'switchRoom') {
			if (!this.roomSystem) return;
			this.roomSystem.activeRoomId = message.roomId as string;
			saveRoomSystem(this.roomSystem);
			const room = getRoom(this.roomSystem, message.roomId as string);
			if (room) {
				this.layoutWatcher?.markOwnWrite();
				writeLayoutToFile(room.layout);
				this.webview?.postMessage({ type: 'layoutLoaded', layout: room.layout });
			}
		} else if (message.type === 'createRoom') {
			if (!this.roomSystem) return;
			const activeRoom = getRoom(this.roomSystem, this.roomSystem.activeRoomId);
			createRoomFn(this.roomSystem, (message.name as string) || 'New Room', activeRoom?.layout);
			saveRoomSystem(this.roomSystem);
			this.sendRoomList();
		} else if (message.type === 'deleteRoom') {
			if (!this.roomSystem) return;
			const wasActive = this.roomSystem.activeRoomId === message.roomId;
			if (deleteRoomFn(this.roomSystem, message.roomId as string)) {
				saveRoomSystem(this.roomSystem);
				this.sendRoomList();
				if (wasActive) {
					const newActive = getRoom(this.roomSystem, this.roomSystem.activeRoomId);
					if (newActive) {
						this.layoutWatcher?.markOwnWrite();
						writeLayoutToFile(newActive.layout);
						this.webview?.postMessage({ type: 'layoutLoaded', layout: newActive.layout });
					}
				}
			}
		} else if (message.type === 'renameRoom') {
			if (!this.roomSystem) return;
			renameRoomFn(this.roomSystem, message.roomId as string, message.name as string);
			saveRoomSystem(this.roomSystem);
			this.sendRoomList();
		} else if (message.type === 'setAgentRoom') {
			if (!this.roomSystem) return;
			setAgentRoom(this.roomSystem, message.agentId as number, message.roomId as string);
			saveRoomSystem(this.roomSystem);
			this.sendRoomList();
		} else if (message.type === 'webviewReady') {
			restoreAgents(
				this.context,
				this.nextAgentId, this.nextTerminalIndex,
				this.agents, this.knownJsonlFiles,
				this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
				this.jsonlPollTimers, this.projectScanTimer, this.activeAgentId,
				this.webviewRef, this.persistAgents,
			);
			const soundEnabled = this.context.globalState.get<boolean>(GLOBAL_KEY_SOUND_ENABLED, true);
			const alertSettings = this.context.globalState.get(GLOBAL_KEY_ALERT_SETTINGS);
			const pinnedAgentIds = this.context.globalState.get<number[]>(GLOBAL_KEY_PINNED_AGENTS);
			const ambianceSettings = this.context.globalState.get(GLOBAL_KEY_AMBIANCE_SETTINGS);
			const minimapEnabled = this.context.globalState.get<boolean>(GLOBAL_KEY_MINIMAP_ENABLED, true);
			this.webview?.postMessage({ type: 'settingsLoaded', soundEnabled, alertSettings: alertSettings ?? null, pinnedAgentIds: pinnedAgentIds ?? null, ambianceSettings: ambianceSettings ?? null, minimapEnabled });

			// Auto-start server if it was enabled when VS Code last closed
			const serverWasEnabled = this.context.globalState.get<boolean>(GLOBAL_KEY_SERVER_ENABLED, false);
			if (serverWasEnabled && !this.server?.getUrl()) {
				this.toggleServer().catch(err => {
					console.error('[Pixel Agents] Auto-start server failed:', err);
				});
			}

			const projectDir = getProjectDirPath();
			const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
			console.log('[Extension] workspaceRoot:', workspaceRoot);
			console.log('[Extension] projectDir:', projectDir);
			if (projectDir) {
				ensureProjectScan(
					projectDir, this.knownJsonlFiles, this.projectScanTimer, this.activeAgentId,
					this.nextAgentId, this.agents,
					this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
					this.webviewRef, this.persistAgents,
				);

				(async () => {
					try {
						console.log('[Extension] Loading furniture assets...');
						const extensionPath = this.extensionUri.fsPath;
						console.log('[Extension] extensionPath:', extensionPath);
						const bundledAssetsDir = path.join(extensionPath, 'dist', 'assets');
						let assetsRoot: string | null = null;
						if (fs.existsSync(bundledAssetsDir)) {
							console.log('[Extension] Found bundled assets at dist/');
							assetsRoot = path.join(extensionPath, 'dist');
						} else if (workspaceRoot) {
							console.log('[Extension] Trying workspace for assets...');
							assetsRoot = workspaceRoot;
						}

						if (!assetsRoot) {
							console.log('[Extension] ⚠️  No assets directory found');
							if (this.webview) {
								sendLayout(this.context, this.webviewRef, this.defaultLayout);
								this.startLayoutWatcher();
							}
							return;
						}

						console.log('[Extension] Using assetsRoot:', assetsRoot);
						this.defaultLayout = loadDefaultLayout(assetsRoot);

						const charSprites = await loadCharacterSprites(assetsRoot);
						if (charSprites && this.webview) {
							console.log('[Extension] Character sprites loaded, sending to webview');
							sendCharacterSpritesToWebview(this.webview, charSprites);
						}

						const floorTiles = await loadFloorTiles(assetsRoot);
						if (floorTiles && this.webview) {
							console.log('[Extension] Floor tiles loaded, sending to webview');
							sendFloorTilesToWebview(this.webview, floorTiles);
						}

						const wallTiles = await loadWallTiles(assetsRoot);
						if (wallTiles && this.webview) {
							console.log('[Extension] Wall tiles loaded, sending to webview');
							sendWallTilesToWebview(this.webview, wallTiles);
						}

						const assets = await loadFurnitureAssets(assetsRoot);
						if (assets && this.webview) {
							console.log('[Extension] ✅ Assets loaded, sending to webview');
							sendAssetsToWebview(this.webview, assets);
						}
					} catch (err) {
						console.error('[Extension] ❌ Error loading assets:', err);
					}
					if (this.webview) {
						console.log('[Extension] Sending saved layout');
						sendLayout(this.context, this.webviewRef, this.defaultLayout);
						this.startLayoutWatcher();
					}
				})();
			} else {
				(async () => {
					try {
						const ep = this.extensionUri.fsPath;
						const bundled = path.join(ep, 'dist', 'assets');
						if (fs.existsSync(bundled)) {
							const distRoot = path.join(ep, 'dist');
							this.defaultLayout = loadDefaultLayout(distRoot);
							const cs = await loadCharacterSprites(distRoot);
							if (cs && this.webview) {
								sendCharacterSpritesToWebview(this.webview, cs);
							}
							const ft = await loadFloorTiles(distRoot);
							if (ft && this.webview) {
								sendFloorTilesToWebview(this.webview, ft);
							}
							const wt = await loadWallTiles(distRoot);
							if (wt && this.webview) {
								sendWallTilesToWebview(this.webview, wt);
							}
						}
					} catch { /* ignore */ }
					if (this.webview) {
						sendLayout(this.context, this.webviewRef, this.defaultLayout);
						this.startLayoutWatcher();
					}
				})();
			}
			this.profiles = loadProfiles();
			this.roomSystem = loadRoomSystem(this.defaultLayout);
			this.sendRoomList();
			sendExistingAgents(this.agents, this.context, this.webviewRef, this.profiles);
		} else if (message.type === 'requestConsoleData') {
			this.sendConsoleData();
		} else if (message.type === 'refreshAgents') {
			console.log('[Pixel Agents] Manual refresh requested');
			manualRefreshAgents(
				this.knownJsonlFiles,
				this.nextAgentId, this.agents, this.activeAgentId,
				this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
				this.webviewRef, this.persistAgents,
			);
		} else if (message.type === 'renameAgent') {
			const agent = this.agents.get(message.id as number);
			if (agent) {
				const previousLabel = agent.label;
				agent.label = message.label as string;
				agent.isUserRenamed = true;
				this.webview?.postMessage({ type: 'agentLabel', id: message.id, label: message.label });
				const profile = matchProfile(this.profiles, message.label as string);
				if (profile) {
					if (previousLabel && !profile.originalName) {
						profile.originalName = previousLabel;
					}
					profile.lifetimeStats.lastSeen = Date.now();
					saveProfiles(this.profiles);
				} else {
					const seatMeta = this.context.workspaceState.get<Record<string, { palette?: number; hueShift?: number; seatId?: string }>>(WORKSPACE_KEY_AGENT_SEATS, {});
					const meta = seatMeta[message.id as number];
					const newProfile = createProfile(message.label as string, meta?.palette ?? 0, meta?.hueShift ?? 0, meta?.seatId ?? null, previousLabel ?? undefined);
					this.profiles.push(newProfile);
					saveProfiles(this.profiles);
				}
				this.persistAgents();
				console.log(`[Pixel Agents] Renamed agent ${message.id} → "${message.label}"`);
				agentLog('info', `Agent #${message.id} renamed → "${message.label}"`);
			}
		} else if (message.type === 'removeAgentFromConsole') {
			const agent = this.agents.get(message.id as number);
			if (agent) {
				console.log(`[Pixel Agents] Removing agent ${message.id} from console`);
				agentLog('remove', `Agent #${message.id} removed from console — ${agent.label || 'unnamed'}`);
				this.updateAgentProfile(agent);
				this.knownJsonlFiles.delete(agent.jsonlFile);
				removeAgent(
					message.id as number, this.agents,
					this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
					this.jsonlPollTimers, this.persistAgents,
				);
				this.webview?.postMessage({ type: 'agentClosed', id: message.id });
			}
		} else if (message.type === 'toggleAgentVisibility') {
			const agent = this.agents.get(message.id as number);
			if (!agent) return;
			if (message.visible) {
				this.hiddenAgentIds.delete(message.id as number);
				this.webview?.postMessage({ type: 'agentCreated', id: message.id });
				const singleMap = new Map([[message.id as number, agent]]);
				sendCurrentAgentStatuses(singleMap, this.webview);
				console.log(`[Pixel Agents] Agent ${message.id} shown`);
				agentLog('info', `Agent #${message.id} shown`);
			} else {
				this.hiddenAgentIds.add(message.id as number);
				this.webview?.postMessage({ type: 'agentClosed', id: message.id });
				console.log(`[Pixel Agents] Agent ${message.id} hidden`);
				agentLog('info', `Agent #${message.id} hidden`);
			}
		} else if (message.type === 'openSessionsFolder') {
			const projectDir = getProjectDirPath();
			if (projectDir && fs.existsSync(projectDir)) {
				vscode.env.openExternal(vscode.Uri.file(projectDir));
			}
		} else if (message.type === 'exportLayout') {
			const layout = readLayoutFromFile();
			if (!layout) {
				vscode.window.showWarningMessage('Pixel Agents: No saved layout to export.');
				return;
			}
			const uri = await vscode.window.showSaveDialog({
				filters: { 'JSON Files': ['json'] },
				defaultUri: vscode.Uri.file(path.join(os.homedir(), 'pixel-agents-layout.json')),
			});
			if (uri) {
				fs.writeFileSync(uri.fsPath, JSON.stringify(layout, null, 2), 'utf-8');
				vscode.window.showInformationMessage('Pixel Agents: Layout exported successfully.');
			}
		} else if (message.type === 'importLayout') {
			const uris = await vscode.window.showOpenDialog({
				filters: { 'JSON Files': ['json'] },
				canSelectMany: false,
			});
			if (!uris || uris.length === 0) return;
			try {
				const raw = fs.readFileSync(uris[0].fsPath, 'utf-8');
				const imported = JSON.parse(raw) as Record<string, unknown>;
				if (imported.version !== 1 || !Array.isArray(imported.tiles)) {
					vscode.window.showErrorMessage('Pixel Agents: Invalid layout file.');
					return;
				}
				this.layoutWatcher?.markOwnWrite();
				writeLayoutToFile(imported);
				this.webview?.postMessage({ type: 'layoutLoaded', layout: imported });
				vscode.window.showInformationMessage('Pixel Agents: Layout imported successfully.');
			} catch {
				vscode.window.showErrorMessage('Pixel Agents: Failed to read or parse layout file.');
			}
		}
	}

	/** Replay full state to HTTP server SSE clients (called when new client connects) */
	private replayStateToServer(): void {
		if (!this.server) return;
		// Replay settings
		const soundEnabled = this.context.globalState.get<boolean>(GLOBAL_KEY_SOUND_ENABLED, true);
		const alertSettings = this.context.globalState.get(GLOBAL_KEY_ALERT_SETTINGS);
		const ambianceSettings = this.context.globalState.get(GLOBAL_KEY_AMBIANCE_SETTINGS);
		this.server.broadcast({ type: 'settingsLoaded', soundEnabled, alertSettings: alertSettings ?? null, pinnedAgentIds: null, ambianceSettings: ambianceSettings ?? null });

		// Replay room list
		if (this.roomSystem) {
			this.server.broadcast({
				type: 'roomSystemLoaded',
				rooms: this.roomSystem.rooms.map(r => ({ id: r.id, name: r.name })),
				activeRoomId: this.roomSystem.activeRoomId,
				agentRoomAssignments: this.roomSystem.agentRoomAssignments,
			});
		}

		// Replay existing agents
		const agentIds: number[] = [];
		for (const id of this.agents.keys()) agentIds.push(id);
		agentIds.sort((a, b) => a - b);
		const agentMeta = this.context.workspaceState.get<Record<string, { palette?: number; hueShift?: number; seatId?: string }>>(WORKSPACE_KEY_AGENT_SEATS, {});
		const agentInfo: Record<number, { label?: string | null; source?: string | null; hasActiveTools?: boolean; isError?: boolean }> = {};
		for (const [id, agent] of this.agents) {
			let isError = false;
			try { fs.statSync(agent.jsonlFile); } catch { isError = true; }
			agentInfo[id] = { label: agent.label, source: agent.source, hasActiveTools: agent.activeToolStatuses.size > 0 || agent.isWaiting, isError };
		}
		this.server.broadcast({ type: 'existingAgents', agents: agentIds, agentMeta, agentInfo });

		// Replay layout
		const layout = readLayoutFromFile();
		if (layout) {
			this.server.broadcast({ type: 'layoutLoaded', layout });
		}

		// Replay agent statuses
		for (const [agentId, agent] of this.agents) {
			for (const [toolId, status] of agent.activeToolStatuses) {
				this.server.broadcast({ type: 'agentToolStart', id: agentId, toolId, status });
			}
			if (agent.isWaiting) {
				this.server.broadcast({ type: 'agentStatus', id: agentId, status: 'waiting' });
			}
			if (agent.label) {
				this.server.broadcast({ type: 'agentLabel', id: agentId, label: agent.label });
			}
			if (agent.source) {
				this.server.broadcast({ type: 'agentSource', id: agentId, source: agent.source });
			}
		}
	}

	/** Send message to both webview and HTTP server SSE clients */
	broadcastMessage(msg: object): void {
		this.webview?.postMessage(msg);
		this.server?.broadcast(msg);
	}

	/** Broadcast to HTTP server only (webview gets it from webviewRef) */
	broadcastToServer(msg: object): void {
		this.server?.broadcast(msg);
	}

	/** Send current room list to webview */
	private sendRoomList(): void {
		if (!this.roomSystem) return;
		this.webview?.postMessage({
			type: 'roomSystemLoaded',
			rooms: this.roomSystem.rooms.map(r => ({ id: r.id, name: r.name })),
			activeRoomId: this.roomSystem.activeRoomId,
			agentRoomAssignments: this.roomSystem.agentRoomAssignments,
		});
	}

	/** Toggle the localhost HTTP server */
	async toggleServer(): Promise<void> {
		if (this.server?.getUrl()) {
			unregisterServer(process.pid);
			this.server.stop();
			this.server = null;
			this.serverTunnelUrl = null;
			this.serverStatusBar?.dispose();
			this.serverStatusBar = null;
			this.context.globalState.update(GLOBAL_KEY_SERVER_ENABLED, false);
			vscode.window.showInformationMessage('Pixel Agents: Localhost server stopped.');
		} else {
			const distPath = path.join(this.extensionUri.fsPath, 'dist');
			this.server = new PixelAgentServer();
			this.serverTunnelUrl = null;
			// Register message handler so browser clients can interact
			this.server.onMessage((msg) => {
				this.handleWebviewMessage(msg);
			});
			// Replay full state when a new SSE client connects
			this.server.onClientConnect(() => {
				this.replayStateToServer();
			});
			// Wire up sessions endpoint
			this.server.onSessionsRequest(() => readRegistry());

			try {
				const { port, url: localUrl } = await this.server.startWithPortScan(DEFAULT_SERVER_PORT, MAX_SERVER_PORT, distPath);

				// Register in the shared server registry
				const workspace = vscode.workspace.workspaceFolders?.[0]?.name || 'Unknown';
				registerServer({
					port,
					workspace,
					pid: process.pid,
					tunnelUrl: null,
					startedAt: new Date().toISOString(),
				});

				// Status bar — show local URL first, then upgrade to tunnel URL if available
				this.serverStatusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
				this.serverStatusBar.text = `$(globe) ${localUrl}`;
				this.serverStatusBar.tooltip = 'Pixel Agents Server — click to copy URL';
				this.serverStatusBar.command = COMMAND_COPY_SERVER_URL;
				this.serverStatusBar.show();
				this.context.globalState.update(GLOBAL_KEY_SERVER_ENABLED, true);

				// Request a dev tunnel for remote access
				this.setupTunnel(localUrl);
			} catch (err) {
				this.server = null;
				vscode.window.showErrorMessage(`Pixel Agents: Failed to start server — ${err}`);
			}
		}
	}

	/** Copy the best available server URL to clipboard */
	copyServerUrl(): void {
		const url = this.serverTunnelUrl || this.server?.getUrl();
		if (url) {
			vscode.env.clipboard.writeText(url);
			vscode.window.showInformationMessage(`Copied: ${url}`);
		} else {
			vscode.window.showInformationMessage('Pixel Agents: Server is not running.');
		}
	}

	/** Request a VS Code dev tunnel and update the status bar with the public URL */
	private async setupTunnel(localUrl: string): Promise<void> {
		try {
			const localUri = vscode.Uri.parse(localUrl);
			const externalUri = await vscode.env.asExternalUri(localUri);
			const tunnelUrl = externalUri.toString().replace(/\/$/, '');

			// If we got back a different URL, it's a real tunnel
			if (tunnelUrl !== localUrl) {
				this.serverTunnelUrl = tunnelUrl;
				updateTunnelUrl(process.pid, tunnelUrl);
				if (this.serverStatusBar) {
					this.serverStatusBar.text = `$(globe) ${tunnelUrl}`;
					this.serverStatusBar.tooltip = `Pixel Agents Server\nLocal: ${localUrl}\nTunnel: ${tunnelUrl}\nClick to copy`;
				}
				vscode.window.showInformationMessage(
					`Pixel Agents: Server live at ${tunnelUrl}`,
					'Copy URL',
				).then((choice) => {
					if (choice === 'Copy URL') {
						vscode.env.clipboard.writeText(tunnelUrl);
					}
				});
			} else {
				vscode.window.showInformationMessage(
					`Pixel Agents: Server started at ${localUrl} (sign in to GitHub for remote tunnel access)`,
				);
			}
		} catch {
			// Tunnel not available — local-only is fine
			vscode.window.showInformationMessage(`Pixel Agents: Server started at ${localUrl}`);
		}
	}

	/** Update profile stats when an agent is removed */
	private updateAgentProfile(agent: AgentState): void {
		if (!agent.label) return;
		const profile = matchProfile(this.profiles, agent.label);
		if (!profile) return;
		const sessionTime = Date.now() - agent.createdAt;
		const seatMeta = this.context.workspaceState.get<Record<string, { palette?: number; hueShift?: number; seatId?: string }>>(WORKSPACE_KEY_AGENT_SEATS, {});
		const meta = seatMeta[agent.id];
		updateProfileStats(profile, {
			activeTime: sessionTime,
			palette: meta?.palette,
			hueShift: meta?.hueShift,
			seatId: meta?.seatId,
		});
		saveProfiles(this.profiles);
	}

	/** Export current saved layout to webview-ui/public/assets/default-layout.json (dev utility) */
	exportDefaultLayout(): void {
		const layout = readLayoutFromFile();
		if (!layout) {
			vscode.window.showWarningMessage('Pixel Agents: No saved layout found.');
			return;
		}
		const workspaceRoot = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
		if (!workspaceRoot) {
			vscode.window.showErrorMessage('Pixel Agents: No workspace folder found.');
			return;
		}
		const targetPath = path.join(workspaceRoot, 'webview-ui', 'public', 'assets', 'default-layout.json');
		const json = JSON.stringify(layout, null, 2);
		fs.writeFileSync(targetPath, json, 'utf-8');
		vscode.window.showInformationMessage(`Pixel Agents: Default layout exported to ${targetPath}`);
	}

	private sendConsoleData(): void {
		if (!this.webview) return;
		const now = Date.now();
		const agents: Array<Record<string, unknown>> = [];

		// Build project groups for labeling
		const allDirs = getAllProjectDirPaths();
		const workspacePath = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || '';
		const projectGroups = buildProjectGroups(allDirs, workspacePath);

		// Build a lookup: dirBasename → project group label
		// buildProjectGroups merges alternate encodings, so we need to map ALL
		// dir basenames individually using the same segment-based classification.
		const dirToGroup = new Map<string, { label: string; isWorkspaceRoot: boolean }>();
		const wsStripped = workspacePath
			.replace(/^\/mnt\/[a-zA-Z]\//, '')
			.replace(/^[a-zA-Z]:[\\\/]/, '')
			.replace(/\\/g, '/');
		const wsSegs = wsStripped.split('/').filter(s => s)
			.map(s => s.replace(/[^a-zA-Z0-9]/g, ''))
			.filter(s => s.length > 0);
		const wsSegCount = wsSegs.length;
		const wsFolderName = path.basename(workspacePath).replace(/^~/, '');

		for (const d of allDirs) {
			const bn = path.basename(d);
			// Strip encoding prefix and split into segments
			let cleaned = bn;
			cleaned = cleaned.replace(/^-mnt-[a-zA-Z]-/, '');
			cleaned = cleaned.replace(/^[a-zA-Z]--/, '');
			const segs = cleaned.split('-').filter(s => s.length > 0);
			if (segs.length <= wsSegCount) {
				dirToGroup.set(bn, { label: wsFolderName, isWorkspaceRoot: true });
			} else {
				const suffix = segs.slice(wsSegCount).join('-');
				dirToGroup.set(bn, { label: suffix || bn, isWorkspaceRoot: false });
			}
		}

		for (const [id, agent] of this.agents) {
			let mtimeAge = 'unknown';
			let isError = false;
			try {
				const stat = fs.statSync(agent.jsonlFile);
				const ageMs = now - stat.mtimeMs;
				if (ageMs < 60_000) mtimeAge = `${Math.round(ageMs / 1000)}s ago`;
				else if (ageMs < 3_600_000) mtimeAge = `${Math.round(ageMs / 60_000)}m ago`;
				else mtimeAge = `${Math.round(ageMs / 3_600_000)}h ago`;
			} catch (e) {
				mtimeAge = `ERROR: ${e}`;
				isError = true;
			}

			const createdAgeMs = now - agent.createdAt;
			let createdAge: string;
			if (createdAgeMs < 60_000) createdAge = `${Math.round(createdAgeMs / 1000)}s ago`;
			else if (createdAgeMs < 3_600_000) createdAge = `${Math.round(createdAgeMs / 60_000)}m ago`;
			else createdAge = `${Math.round(createdAgeMs / 3_600_000)}h ago`;

			// Find project group for this agent
			const agentDirBasename = path.basename(agent.projectDir);
			const groupInfo = dirToGroup.get(agentDirBasename);

			agents.push({
				id,
				source: agent.source,
				label: agent.label,
				jsonlFile: path.basename(agent.jsonlFile),
				projectDir: path.basename(agent.projectDir),
				isHeadless: !agent.terminalRef,
				mtimeAge,
				createdAge,
				hasActiveTools: agent.activeToolStatuses.size > 0,
				isWaiting: agent.isWaiting,
				isError,
				isVisible: !this.hiddenAgentIds.has(id),
				projectGroup: groupInfo?.label ?? agentDirBasename,
				isWorkspaceRoot: groupInfo?.isWorkspaceRoot ?? false,
			});
		}

		// Detect duplicates
		const fileToIds = new Map<string, number[]>();
		for (const [id, agent] of this.agents) {
			const basename = path.basename(agent.jsonlFile);
			const ids = fileToIds.get(basename) || [];
			ids.push(id);
			fileToIds.set(basename, ids);
		}
		const duplicates: Array<{ file: string; agentIds: number[] }> = [];
		for (const [file, ids] of fileToIds) {
			if (ids.length > 1) {
				duplicates.push({ file, agentIds: ids });
			}
		}

		const scannedDirs = allDirs.map(d => path.basename(d));

		this.webview.postMessage({
			type: 'consoleData',
			data: {
				agents,
				scannedDirs,
				knownFileCount: this.knownJsonlFiles.size,
				duplicates,
				logs: getLogs(),
				projectGroups: projectGroups.map(g => ({
					label: g.label,
					isWorkspaceRoot: g.isWorkspaceRoot,
					dirBasename: g.dirBasename,
				})),
			},
		});
	}

	private startLayoutWatcher(): void {
		if (this.layoutWatcher) return;
		this.layoutWatcher = watchLayoutFile((layout) => {
			console.log('[Pixel Agents] External layout change — pushing to webview');
			this.webview?.postMessage({ type: 'layoutLoaded', layout });
		});
	}

	dispose() {
		if (this.server) {
			unregisterServer(process.pid);
		}
		this.server?.stop();
		this.server = null;
		this.serverStatusBar?.dispose();
		this.serverStatusBar = null;
		this.layoutWatcher?.dispose();
		this.layoutWatcher = null;
		for (const id of [...this.agents.keys()]) {
			removeAgent(
				id, this.agents,
				this.fileWatchers, this.pollingTimers, this.waitingTimers, this.permissionTimers,
				this.jsonlPollTimers, this.persistAgents,
			);
		}
		if (this.projectScanTimer.current) {
			clearInterval(this.projectScanTimer.current);
			this.projectScanTimer.current = null;
		}
	}
}

export function getWebviewContent(webview: vscode.Webview, extensionUri: vscode.Uri): string {
	const distPath = vscode.Uri.joinPath(extensionUri, 'dist', 'webview');
	const indexPath = vscode.Uri.joinPath(distPath, 'index.html').fsPath;

	let html = fs.readFileSync(indexPath, 'utf-8');

	html = html.replace(/(href|src)="\.\/([^"]+)"/g, (_match, attr, filePath) => {
		const fileUri = vscode.Uri.joinPath(distPath, filePath);
		const webviewUri = webview.asWebviewUri(fileUri);
		return `${attr}="${webviewUri}"`;
	});

	return html;
}
