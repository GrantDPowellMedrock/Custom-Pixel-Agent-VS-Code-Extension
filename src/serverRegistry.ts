import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { LAYOUT_FILE_DIR, REGISTRY_FILE_NAME } from './constants.js';

export interface ServerRegistryEntry {
	port: number;
	workspace: string;
	pid: number;
	tunnelUrl: string | null;
	startedAt: string; // ISO 8601
}

function getRegistryFilePath(): string {
	return path.join(os.homedir(), LAYOUT_FILE_DIR, REGISTRY_FILE_NAME);
}

/** Check if a PID is alive. EPERM = alive (permission denied), ESRCH = dead. */
function isPidAlive(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return true;
	} catch (err: unknown) {
		const code = (err as NodeJS.ErrnoException).code;
		// EPERM means process exists but we can't signal it — still alive
		return code === 'EPERM';
	}
}

/** Read registry from disk, cleaning stale PIDs on every read */
export function readRegistry(): ServerRegistryEntry[] {
	const filePath = getRegistryFilePath();
	let entries: ServerRegistryEntry[] = [];
	try {
		if (!fs.existsSync(filePath)) return [];
		const raw = fs.readFileSync(filePath, 'utf-8');
		entries = JSON.parse(raw) as ServerRegistryEntry[];
	} catch {
		return [];
	}

	// Clean stale PIDs
	const alive = entries.filter(e => isPidAlive(e.pid));
	if (alive.length !== entries.length) {
		writeRegistry(alive);
	}
	return alive;
}

/** Register a server entry (upsert by PID) */
export function registerServer(entry: ServerRegistryEntry): void {
	const entries = readRegistry().filter(e => e.pid !== entry.pid);
	entries.push(entry);
	writeRegistry(entries);
}

/** Unregister a server by PID */
export function unregisterServer(pid: number): void {
	const entries = readRegistry().filter(e => e.pid !== pid);
	writeRegistry(entries);
}

/** Update the tunnel URL for a given PID entry */
export function updateTunnelUrl(pid: number, tunnelUrl: string): void {
	const entries = readRegistry();
	const entry = entries.find(e => e.pid === pid);
	if (entry) {
		entry.tunnelUrl = tunnelUrl;
		writeRegistry(entries);
	}
}

/** Atomic write to registry file */
function writeRegistry(entries: ServerRegistryEntry[]): void {
	const filePath = getRegistryFilePath();
	const dir = path.dirname(filePath);
	try {
		if (!fs.existsSync(dir)) {
			fs.mkdirSync(dir, { recursive: true });
		}
		const json = JSON.stringify(entries, null, 2);
		const tmpPath = filePath + '.tmp';
		fs.writeFileSync(tmpPath, json, 'utf-8');
		fs.renameSync(tmpPath, filePath);
	} catch (err) {
		console.error('[Pixel Agents] Failed to write server registry:', err);
	}
}
