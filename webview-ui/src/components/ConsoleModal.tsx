import { useState, useEffect } from 'react'
import { vscode } from '../vscodeApi.js'
import type { AlertHistoryEntry } from '../office/types.js'
import { AlertEventType, ALERT_EVENT_LABELS, ALERT_EVENT_COLORS } from '../office/types.js'

export interface AgentConsoleEntry {
  id: number
  source: 'VS' | 'T' | 'WSL' | null
  label: string | null
  jsonlFile: string
  projectDir: string
  isHeadless: boolean
  mtimeAge: string
  createdAge: string
  hasActiveTools: boolean
  isWaiting: boolean
  isError: boolean
  isVisible: boolean
  projectGroup: string
  isWorkspaceRoot: boolean
}

export interface ProjectGroupInfo {
  label: string
  isWorkspaceRoot: boolean
  dirBasename: string
}

export interface LogEntry {
  timestamp: number
  level: 'info' | 'create' | 'remove' | 'reassign' | 'warn' | 'error'
  message: string
}

export interface ConsoleData {
  agents: AgentConsoleEntry[]
  scannedDirs: string[]
  knownFileCount: number
  duplicates: Array<{ file: string; agentIds: number[] }>
  logs: LogEntry[]
  projectGroups?: ProjectGroupInfo[]
}

interface ConsoleModalProps {
  isOpen: boolean
  onClose: () => void
  alertHistory: AlertHistoryEntry[]
  onClearAlertHistory: () => void
}

function sourceColor(source: string | null): string {
  switch (source) {
    case 'VS': return '#89b4fa'
    case 'T': return '#a6e3a1'
    case 'WSL': return '#fab387'
    default: return '#888'
  }
}

function logColor(level: LogEntry['level']): string {
  switch (level) {
    case 'create': return '#a6e3a1'
    case 'remove': return '#f38ba8'
    case 'reassign': return '#f9e2af'
    case 'warn': return '#f9e2af'
    case 'error': return '#fab387'
    case 'info': return '#999'
  }
}

function relativeTime(timestamp: number, now: number): string {
  const ageMs = now - timestamp
  if (ageMs < 1000) return 'just now'
  if (ageMs < 60_000) return `${Math.round(ageMs / 1000)}s ago`
  if (ageMs < 3_600_000) return `${Math.round(ageMs / 60_000)}m ago`
  return `${Math.round(ageMs / 3_600_000)}h ago`
}

function statusText(agent: AgentConsoleEntry): { text: string; color: string } {
  if (agent.isError) return { text: 'ERROR', color: '#f38ba8' }
  if (agent.hasActiveTools) return { text: 'ACTIVE', color: '#a6e3a1' }
  if (agent.isWaiting) return { text: 'WAITING', color: '#cca700' }
  return { text: 'IDLE', color: '#888' }
}

const rowStyle: React.CSSProperties = {
  padding: '4px 10px',
  borderBottom: '1px solid rgba(255,255,255,0.06)',
  fontSize: '16px',
  color: '#999',
  fontFamily: 'monospace',
}

export function ConsoleModal({ isOpen, onClose, alertHistory, onClearAlertHistory }: ConsoleModalProps) {
  const [data, setData] = useState<ConsoleData | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)
  const [logsOpen, setLogsOpen] = useState(false)
  const [alertHistoryOpen, setAlertHistoryOpen] = useState(false)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())

  useEffect(() => {
    if (!isOpen) return
    vscode.postMessage({ type: 'requestConsoleData' })
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'consoleData') setData(e.data.data as ConsoleData)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const timer = setInterval(() => {
      vscode.postMessage({ type: 'requestConsoleData' })
    }, 2000)
    return () => clearInterval(timer)
  }, [isOpen])

  if (!isOpen) return null

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          top: 0, left: 0, width: '100%', height: '100%',
          background: 'rgba(0, 0, 0, 0.5)',
          zIndex: 49,
        }}
      />
      <div
        style={{
          position: 'fixed',
          top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 50,
          background: 'var(--pixel-bg)',
          border: '2px solid var(--pixel-border)',
          borderRadius: 0,
          padding: '4px',
          boxShadow: 'var(--pixel-shadow)',
          minWidth: 500,
          maxWidth: '90vw',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '4px 10px', borderBottom: '1px solid var(--pixel-border)', marginBottom: '4px',
        }}>
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Console</span>
          <button
            onClick={onClose}
            onMouseEnter={() => setHovered('close')}
            onMouseLeave={() => setHovered(null)}
            style={{
              background: hovered === 'close' ? 'rgba(255,255,255,0.08)' : 'transparent',
              border: 'none', borderRadius: 0,
              color: 'rgba(255,255,255,0.6)', fontSize: '24px',
              cursor: 'pointer', padding: '0 4px', lineHeight: 1,
            }}
          >
            X
          </button>
        </div>

        {!data ? (
          <div style={{ padding: '10px', fontSize: '20px', color: '#888' }}>Loading...</div>
        ) : (
          <div style={{ fontFamily: 'monospace' }}>
            {/* Summary */}
            <div style={{ ...rowStyle, color: '#a6e3a1', borderBottom: '1px solid var(--pixel-border)' }}>
              {data.agents.length} agents | {data.knownFileCount} tracked files | {data.scannedDirs.length} dirs
            </div>
            <div style={{ ...rowStyle, color: '#666', fontSize: '14px' }}>
              dirs: {data.scannedDirs.join(', ')}
            </div>

            {/* Duplicates warning */}
            {data.duplicates.length > 0 && (
              <div style={{
                ...rowStyle, color: '#f38ba8',
                background: 'rgba(243,139,168,0.08)',
              }}>
                WARN: {data.duplicates.length} duplicate(s) — {data.duplicates.map(d =>
                  `${d.file} (agents: ${d.agentIds.join(',')})`
                ).join('; ')}
              </div>
            )}

            {/* Agent list — grouped by project */}
            {(() => {
              const projectGroups = data.projectGroups || []
              const hasMultipleGroups = projectGroups.length > 1

              // Build groups from projectGroups (includes empty groups)
              const agentsByGroup = new Map<string, AgentConsoleEntry[]>()
              const groupInfoMap = new Map<string, ProjectGroupInfo>()
              for (const g of projectGroups) {
                agentsByGroup.set(g.label, [])
                groupInfoMap.set(g.label, g)
              }
              for (const agent of data.agents) {
                const key = agent.projectGroup || 'Unknown'
                const list = agentsByGroup.get(key) || []
                list.push(agent)
                agentsByGroup.set(key, list)
              }

              // Sort: workspace root first, then alphabetical
              const sortedKeys = [...agentsByGroup.keys()].sort((a, b) => {
                const aInfo = groupInfoMap.get(a)
                const bInfo = groupInfoMap.get(b)
                if (aInfo?.isWorkspaceRoot && !bInfo?.isWorkspaceRoot) return -1
                if (!aInfo?.isWorkspaceRoot && bInfo?.isWorkspaceRoot) return 1
                return a.localeCompare(b)
              })

              if (data.agents.length === 0 && !hasMultipleGroups) {
                return (
                  <div style={{ ...rowStyle, color: '#666', textAlign: 'center' }}>
                    No agents tracked.
                  </div>
                )
              }

              return sortedKeys.map(groupKey => {
                const groupAgents = agentsByGroup.get(groupKey) || []
                const isCollapsed = collapsedGroups.has(groupKey)
                const info = groupInfoMap.get(groupKey)
                const isRoot = info?.isWorkspaceRoot ?? false

                return (
                  <div key={groupKey}>
                    {hasMultipleGroups && (
                      <div
                        onClick={() => {
                          if (groupAgents.length === 0) return
                          setCollapsedGroups(prev => {
                            const next = new Set(prev)
                            if (next.has(groupKey)) next.delete(groupKey)
                            else next.add(groupKey)
                            return next
                          })
                        }}
                        style={{
                          ...rowStyle,
                          cursor: groupAgents.length > 0 ? 'pointer' : 'default',
                          userSelect: 'none',
                          color: isRoot ? '#89b4fa' : '#cba6f7',
                          background: 'rgba(255,255,255,0.02)',
                          borderBottom: '1px solid var(--pixel-border)',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          opacity: groupAgents.length === 0 ? 0.5 : 1,
                        }}
                      >
                        {groupAgents.length > 0 && (
                          <span style={{ display: 'inline-block', transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)', transition: 'none', fontSize: '12px' }}>
                            {'\u25B6'}
                          </span>
                        )}
                        <span style={{ fontWeight: 'bold' }}>{groupKey}</span>
                        <span style={{ color: '#666', fontWeight: 'normal' }}>({groupAgents.length})</span>
                      </div>
                    )}
                    {(!hasMultipleGroups || !isCollapsed) && groupAgents.map((agent) => {
                      const st = statusText(agent)
                      return (
                        <div key={agent.id} style={{ ...rowStyle, paddingLeft: hasMultipleGroups ? 24 : 10 }}>
                          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                            <span style={{ color: '#666' }}>#{agent.id}</span>
                            <span style={{ color: sourceColor(agent.source), fontWeight: 'bold' }}>
                              {agent.source || '?'}
                            </span>
                            <span style={{ color: st.color }}>[{st.text}]</span>
                            <span style={{ color: agent.isVisible ? '#cdd6f4' : '#666' }}>
                              {agent.label || '(unnamed)'}
                            </span>
                            {!agent.isVisible && <span style={{ color: '#666' }}>[hidden]</span>}
                          </div>
                          <div style={{ color: '#555', fontSize: '14px', paddingLeft: 16 }}>
                            {agent.isHeadless ? 'headless' : 'terminal'} | file: {agent.mtimeAge} | created: {agent.createdAge} | {agent.jsonlFile}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })
            })()}

            {/* Logs section */}
            <div
              onClick={() => setLogsOpen(!logsOpen)}
              style={{
                ...rowStyle,
                borderTop: '1px solid var(--pixel-border)',
                borderBottom: logsOpen ? '1px solid var(--pixel-border)' : '1px solid rgba(255,255,255,0.06)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: 'rgba(255,255,255,0.8)',
                userSelect: 'none',
              }}
            >
              <span style={{ display: 'inline-block', transform: logsOpen ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'none', fontSize: '12px' }}>
                {'\u25B6'}
              </span>
              <span>Logs ({data.logs.length})</span>
            </div>
            {logsOpen && (
              <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                {data.logs.length === 0 ? (
                  <div style={{ ...rowStyle, color: '#666', textAlign: 'center', fontSize: '14px' }}>
                    No log entries yet.
                  </div>
                ) : (
                  [...data.logs].reverse().map((entry, i) => (
                    <div key={i} style={{
                      padding: '2px 10px',
                      fontSize: '14px',
                      fontFamily: 'monospace',
                      borderBottom: '1px solid rgba(255,255,255,0.03)',
                      display: 'flex',
                      gap: 8,
                    }}>
                      <span style={{ color: '#555', flexShrink: 0 }}>
                        {relativeTime(entry.timestamp, Date.now())}
                      </span>
                      <span style={{ color: logColor(entry.level), flexShrink: 0 }}>
                        [{entry.level}]
                      </span>
                      <span style={{ color: logColor(entry.level) }}>
                        {entry.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* Alert History section */}
            <div
              onClick={() => setAlertHistoryOpen(!alertHistoryOpen)}
              style={{
                ...rowStyle,
                borderTop: '1px solid var(--pixel-border)',
                borderBottom: alertHistoryOpen ? '1px solid var(--pixel-border)' : '1px solid rgba(255,255,255,0.06)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                color: 'rgba(255,255,255,0.8)',
                userSelect: 'none',
              }}
            >
              <span style={{ display: 'inline-block', transform: alertHistoryOpen ? 'rotate(90deg)' : 'rotate(0deg)', transition: 'none', fontSize: '12px' }}>
                {'\u25B6'}
              </span>
              <span>Alert History ({alertHistory.length})</span>
              {alertHistory.length > 0 && (
                <button
                  onClick={(e) => { e.stopPropagation(); onClearAlertHistory() }}
                  onMouseEnter={() => setHovered('clearAlerts')}
                  onMouseLeave={() => setHovered(null)}
                  style={{
                    marginLeft: 'auto',
                    background: hovered === 'clearAlerts' ? 'rgba(255,255,255,0.08)' : 'transparent',
                    border: 'none',
                    borderRadius: 0,
                    color: 'rgba(255,255,255,0.5)',
                    fontSize: '14px',
                    cursor: 'pointer',
                    padding: '0 4px',
                  }}
                >
                  Clear
                </button>
              )}
            </div>
            {alertHistoryOpen && (
              <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                {alertHistory.length === 0 ? (
                  <div style={{ ...rowStyle, color: '#666', textAlign: 'center', fontSize: '14px' }}>
                    No alert history.
                  </div>
                ) : (
                  [...alertHistory].reverse().map((entry) => (
                    <div key={entry.id} style={{
                      padding: '2px 10px',
                      fontSize: '14px',
                      fontFamily: 'monospace',
                      borderBottom: '1px solid rgba(255,255,255,0.03)',
                      display: 'flex',
                      gap: 8,
                    }}>
                      <span style={{ color: '#555', flexShrink: 0 }}>
                        {relativeTime(entry.timestamp, Date.now())}
                      </span>
                      <span style={{
                        color: ALERT_EVENT_COLORS[entry.eventType as AlertEventType] || '#888',
                        flexShrink: 0,
                      }}>
                        [{ALERT_EVENT_LABELS[entry.eventType as AlertEventType] || entry.eventType}]
                      </span>
                      <span style={{ color: '#999' }}>
                        {entry.agentName}: {entry.message}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
