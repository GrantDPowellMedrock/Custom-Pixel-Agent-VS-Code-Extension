import type * as vscode from 'vscode';

export interface AgentState {
	id: number;
	terminalRef: vscode.Terminal | null;
	projectDir: string;
	jsonlFile: string;
	fileOffset: number;
	lineBuffer: string;
	activeToolIds: Set<string>;
	activeToolStatuses: Map<string, string>;
	activeToolNames: Map<string, string>;
	activeSubagentToolIds: Map<string, Set<string>>; // parentToolId → active sub-tool IDs
	activeSubagentToolNames: Map<string, Map<string, string>>; // parentToolId → (subToolId → toolName)
	isWaiting: boolean;
	permissionSent: boolean;
	hadToolsInTurn: boolean;
	/** Session display name (agentName, slug, or first human message) */
	label: string | null;
	/** Whether the label was set by the user (via Agent Manager) and should not be overwritten */
	isUserRenamed: boolean;
	/** Source environment: VS Code extension, Terminal/CLI, or WSL */
	source: 'VS' | 'T' | 'WSL' | null;
	/** Timestamp when agent was created (used for cleanup grace period) */
	createdAt: number;
}

export interface PersistedAgent {
	id: number;
	terminalName: string | null;
	jsonlFile: string;
	projectDir: string;
	label?: string | null;
	isUserRenamed?: boolean;
	source?: 'VS' | 'T' | 'WSL' | null;
}
