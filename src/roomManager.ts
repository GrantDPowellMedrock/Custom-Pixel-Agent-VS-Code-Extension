import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { LAYOUT_FILE_DIR, ROOM_FILE_NAME } from './constants.js';
import { readLayoutFromFile } from './layoutPersistence.js';

export interface Room {
	id: string;
	name: string;
	layout: Record<string, unknown>;
}

export interface RoomSystem {
	rooms: Room[];
	activeRoomId: string;
	agentRoomAssignments: Record<number, string>;
}

function getRoomFilePath(): string {
	return path.join(os.homedir(), LAYOUT_FILE_DIR, ROOM_FILE_NAME);
}

/** Load room system from disk, migrating from layout.json if needed */
export function loadRoomSystem(defaultLayout?: Record<string, unknown> | null): RoomSystem {
	const filePath = getRoomFilePath();
	try {
		if (fs.existsSync(filePath)) {
			const raw = fs.readFileSync(filePath, 'utf-8');
			return JSON.parse(raw) as RoomSystem;
		}
	} catch {
		// Fall through to migration
	}

	// Migration: import existing layout.json as Room 1 "Main Office"
	const existingLayout = readLayoutFromFile();
	const layout = existingLayout || defaultLayout || {};
	const mainRoom: Room = {
		id: crypto.randomUUID(),
		name: 'Main Office',
		layout,
	};
	const system: RoomSystem = {
		rooms: [mainRoom],
		activeRoomId: mainRoom.id,
		agentRoomAssignments: {},
	};
	saveRoomSystem(system);
	return system;
}

/** Save room system to disk (atomic write) */
export function saveRoomSystem(system: RoomSystem): void {
	const filePath = getRoomFilePath();
	const dir = path.dirname(filePath);
	try {
		if (!fs.existsSync(dir)) {
			fs.mkdirSync(dir, { recursive: true });
		}
		const json = JSON.stringify(system, null, 2);
		const tmpPath = filePath + '.tmp';
		fs.writeFileSync(tmpPath, json, 'utf-8');
		fs.renameSync(tmpPath, filePath);
	} catch (err) {
		console.error('[Pixel Agents] Failed to save room system:', err);
	}
}

/** Create a new room, optionally cloning sourceLayout (deep-copy with new furniture UIDs) */
export function createRoom(system: RoomSystem, name: string, sourceLayout?: Record<string, unknown>): Room {
	let layout: Record<string, unknown>;
	if (sourceLayout) {
		layout = JSON.parse(JSON.stringify(sourceLayout)) as Record<string, unknown>;
		// Re-UID all furniture items so they don't conflict with the source room
		if (Array.isArray(layout.furniture)) {
			for (const item of layout.furniture as Array<Record<string, unknown>>) {
				if (item.uid) {
					item.uid = crypto.randomUUID();
				}
			}
		}
	} else {
		layout = { version: 1, cols: 20, rows: 11, tiles: [], furniture: [] };
	}
	const room: Room = {
		id: crypto.randomUUID(),
		name,
		layout,
	};
	system.rooms.push(room);
	return room;
}

/** Delete a room by ID (cannot delete the last room) */
export function deleteRoom(system: RoomSystem, roomId: string): boolean {
	if (system.rooms.length <= 1) return false;
	system.rooms = system.rooms.filter(r => r.id !== roomId);
	// If active room was deleted, switch to first room
	if (system.activeRoomId === roomId) {
		system.activeRoomId = system.rooms[0].id;
	}
	// Remove agent assignments for deleted room
	for (const [agentId, assignedRoom] of Object.entries(system.agentRoomAssignments)) {
		if (assignedRoom === roomId) {
			system.agentRoomAssignments[Number(agentId)] = system.rooms[0].id;
		}
	}
	return true;
}

/** Rename a room */
export function renameRoom(system: RoomSystem, roomId: string, name: string): void {
	const room = system.rooms.find(r => r.id === roomId);
	if (room) room.name = name;
}

/** Get a room by ID */
export function getRoom(system: RoomSystem, roomId: string): Room | undefined {
	return system.rooms.find(r => r.id === roomId);
}

/** Assign an agent to a room */
export function setAgentRoom(system: RoomSystem, agentId: number, roomId: string): void {
	system.agentRoomAssignments[agentId] = roomId;
}

/** Get the room ID for an agent (defaults to active room) */
export function getAgentRoom(system: RoomSystem, agentId: number): string {
	return system.agentRoomAssignments[agentId] || system.activeRoomId;
}
