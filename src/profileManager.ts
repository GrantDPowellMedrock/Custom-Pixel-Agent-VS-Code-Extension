import * as fs from 'fs';
import * as path from 'path';
import * as os from 'os';
import { LAYOUT_FILE_DIR } from './constants.js';

export interface AgentProfileStats {
	totalActiveTime: number;
	totalIdleTime: number;
	totalTurns: number;
	totalToolUses: Record<string, number>;
	sessionsCount: number;
	firstSeen: number;
	lastSeen: number;
}

export interface AgentProfile {
	id: string;
	name: string;
	originalName?: string;
	preferredPalette: number;
	preferredHueShift: number;
	preferredSeatId: string | null;
	lifetimeStats: AgentProfileStats;
}

const PROFILE_FILE_NAME = 'profiles.json';

function getProfileFilePath(): string {
	return path.join(os.homedir(), LAYOUT_FILE_DIR, PROFILE_FILE_NAME);
}

/** Load all profiles from disk */
export function loadProfiles(): AgentProfile[] {
	const filePath = getProfileFilePath();
	try {
		if (!fs.existsSync(filePath)) return [];
		const raw = fs.readFileSync(filePath, 'utf-8');
		return JSON.parse(raw) as AgentProfile[];
	} catch {
		return [];
	}
}

/** Save all profiles to disk (atomic write) */
export function saveProfiles(profiles: AgentProfile[]): void {
	const filePath = getProfileFilePath();
	const dir = path.dirname(filePath);
	try {
		if (!fs.existsSync(dir)) {
			fs.mkdirSync(dir, { recursive: true });
		}
		const json = JSON.stringify(profiles, null, 2);
		const tmpPath = filePath + '.tmp';
		fs.writeFileSync(tmpPath, json, 'utf-8');
		fs.renameSync(tmpPath, filePath);
	} catch (err) {
		console.error('[Pixel Agents] Failed to save profiles:', err);
	}
}

/** Find a profile by name (case-insensitive) */
export function matchProfile(profiles: AgentProfile[], label: string): AgentProfile | null {
	const lower = label.toLowerCase();
	return profiles.find(p => p.name.toLowerCase() === lower) ?? null;
}

/** Find a profile by its originalName (the auto-detected label before user rename) */
export function matchProfileByOriginalName(profiles: AgentProfile[], originalName: string): AgentProfile | null {
	const lower = originalName.toLowerCase();
	return profiles.find(p => p.originalName && p.originalName.toLowerCase() === lower) ?? null;
}

/** Create a new profile */
export function createProfile(
	label: string,
	palette: number,
	hueShift: number,
	seatId: string | null,
	originalName?: string,
): AgentProfile {
	return {
		id: crypto.randomUUID(),
		name: label,
		originalName,
		preferredPalette: palette,
		preferredHueShift: hueShift,
		preferredSeatId: seatId,
		lifetimeStats: {
			totalActiveTime: 0,
			totalIdleTime: 0,
			totalTurns: 0,
			totalToolUses: {},
			sessionsCount: 1,
			firstSeen: Date.now(),
			lastSeen: Date.now(),
		},
	};
}

/** Update a profile's stats from a completed session */
export function updateProfileStats(
	profile: AgentProfile,
	sessionStats: {
		activeTime?: number;
		idleTime?: number;
		turns?: number;
		toolUses?: Record<string, number>;
		palette?: number;
		hueShift?: number;
		seatId?: string | null;
	},
): void {
	profile.lifetimeStats.sessionsCount++;
	profile.lifetimeStats.lastSeen = Date.now();
	if (sessionStats.activeTime) {
		profile.lifetimeStats.totalActiveTime += sessionStats.activeTime;
	}
	if (sessionStats.idleTime) {
		profile.lifetimeStats.totalIdleTime += sessionStats.idleTime;
	}
	if (sessionStats.turns) {
		profile.lifetimeStats.totalTurns += sessionStats.turns;
	}
	if (sessionStats.toolUses) {
		for (const [tool, count] of Object.entries(sessionStats.toolUses)) {
			profile.lifetimeStats.totalToolUses[tool] = (profile.lifetimeStats.totalToolUses[tool] || 0) + count;
		}
	}
	// Update preferences from most recent session
	if (sessionStats.palette !== undefined) {
		profile.preferredPalette = sessionStats.palette;
	}
	if (sessionStats.hueShift !== undefined) {
		profile.preferredHueShift = sessionStats.hueShift;
	}
	if (sessionStats.seatId !== undefined) {
		profile.preferredSeatId = sessionStats.seatId;
	}
}

/** Delete a profile by ID. Returns updated list. */
export function deleteProfile(profiles: AgentProfile[], profileId: string): AgentProfile[] {
	return profiles.filter(p => p.id !== profileId);
}
