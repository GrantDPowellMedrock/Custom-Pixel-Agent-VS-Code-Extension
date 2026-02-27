import { LOG_BUFFER_MAX_ENTRIES } from './constants.js';

export type LogLevel = 'info' | 'create' | 'remove' | 'reassign' | 'warn' | 'error';

export interface LogEntry {
	timestamp: number;
	level: LogLevel;
	message: string;
}

class LogBuffer {
	private entries: LogEntry[] = [];

	addLog(level: LogLevel, message: string): void {
		this.entries.push({ timestamp: Date.now(), level, message });
		if (this.entries.length > LOG_BUFFER_MAX_ENTRIES) {
			this.entries = this.entries.slice(this.entries.length - LOG_BUFFER_MAX_ENTRIES);
		}
	}

	getLogs(): LogEntry[] {
		return this.entries;
	}
}

const logBuffer = new LogBuffer();

export function agentLog(level: LogLevel, message: string): void {
	logBuffer.addLog(level, message);
}

export function getLogs(): LogEntry[] {
	return logBuffer.getLogs();
}
