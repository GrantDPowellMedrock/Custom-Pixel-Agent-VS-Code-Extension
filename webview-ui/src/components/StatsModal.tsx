import { useState, useMemo } from 'react'
import type { AgentStats, TimelineEvent } from '../office/types.js'
import {
  STATS_BAR_MAX_WIDTH_PX,
  STATS_BAR_HEIGHT_PX,
  STATS_CARD_GAP_PX,
  STATS_GRID_COLUMNS,
} from '../constants.js'

interface StatsModalProps {
  isOpen: boolean
  onClose: () => void
  events: Map<number, TimelineEvent[]>
  getAgentStats: (id: number) => AgentStats
  getAllStats: () => AgentStats
  /** Pass tick to force re-render on event changes */
  tick: number
  /** Agent ID → display name from officeState */
  agentLabels: Map<number, string>
}

/** Color palette for tool usage bars */
const TOOL_COLORS: Record<string, string> = {
  Bash: '#a6e3a1',
  Read: '#89b4fa',
  Write: '#f9e2af',
  Edit: '#fab387',
  Grep: '#cba6f7',
  Glob: '#94e2d5',
  WebFetch: '#f38ba8',
  WebSearch: '#eba0ac',
  Task: '#74c7ec',
}

function getToolColor(toolName: string): string {
  return TOOL_COLORS[toolName] || '#888'
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`
  return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`
}

function formatSessionDuration(startMs: number): string {
  return formatDuration(Date.now() - startMs)
}

const cardStyle: React.CSSProperties = {
  background: 'rgba(255,255,255,0.03)',
  border: '1px solid rgba(255,255,255,0.08)',
  borderRadius: 0,
  padding: '8px 10px',
}

const cardTitleStyle: React.CSSProperties = {
  fontSize: '18px',
  color: 'rgba(255,255,255,0.6)',
  marginBottom: 6,
}

const metricValueStyle: React.CSSProperties = {
  fontSize: '24px',
  color: 'rgba(255,255,255,0.95)',
  fontWeight: 'bold',
}

const metricLabelStyle: React.CSSProperties = {
  fontSize: '14px',
  color: '#666',
  marginTop: 2,
}

const tabStyle: React.CSSProperties = {
  padding: '3px 10px',
  fontSize: '18px',
  color: 'var(--pixel-text)',
  background: 'var(--pixel-btn-bg)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
}

const tabActiveStyle: React.CSSProperties = {
  ...tabStyle,
  background: 'var(--pixel-active-bg)',
  border: '2px solid var(--pixel-accent)',
}

function StatsContent({ stats }: { stats: AgentStats }) {
  // Sort tools by usage count
  const sortedTools = useMemo(() => {
    return Object.entries(stats.toolUseCounts)
      .sort((a, b) => b[1] - a[1])
  }, [stats.toolUseCounts])

  const maxToolCount = sortedTools.length > 0 ? sortedTools[0][1] : 1
  const totalTime = stats.totalActiveTime + stats.totalIdleTime
  const activePercent = totalTime > 0 ? (stats.totalActiveTime / totalTime) * 100 : 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: STATS_CARD_GAP_PX }}>
      {/* Active vs Idle bar */}
      <div style={cardStyle}>
        <div style={cardTitleStyle}>Active vs Idle</div>
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8,
        }}>
          <div style={{
            flex: 1,
            height: STATS_BAR_HEIGHT_PX + 4,
            background: '#555',
            position: 'relative',
            overflow: 'hidden',
          }}>
            <div style={{
              position: 'absolute',
              left: 0, top: 0, bottom: 0,
              width: `${activePercent}%`,
              background: '#5ac88c',
            }} />
          </div>
          <span style={{ fontSize: '18px', color: 'rgba(255,255,255,0.9)', minWidth: 50, textAlign: 'right' }}>
            {activePercent.toFixed(0)}%
          </span>
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 4, fontSize: '14px', color: '#888' }}>
          <span>Active: {formatDuration(stats.totalActiveTime)}</span>
          <span>Idle: {formatDuration(stats.totalIdleTime)}</span>
        </div>
      </div>

      {/* Key metrics grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${STATS_GRID_COLUMNS}, 1fr)`,
        gap: STATS_CARD_GAP_PX,
      }}>
        <div style={cardStyle}>
          <div style={metricValueStyle}>{stats.turnCount}</div>
          <div style={metricLabelStyle}>Turns Completed</div>
        </div>
        <div style={cardStyle}>
          <div style={metricValueStyle}>{formatDuration(stats.avgTurnDuration)}</div>
          <div style={metricLabelStyle}>Avg Turn Duration</div>
        </div>
        <div style={cardStyle}>
          <div style={metricValueStyle}>{stats.permissionWaitCount}</div>
          <div style={metricLabelStyle}>Permission Waits</div>
        </div>
        <div style={cardStyle}>
          <div style={metricValueStyle}>{stats.subagentSpawnCount}</div>
          <div style={metricLabelStyle}>Sub-agents Spawned</div>
        </div>
      </div>

      {/* Session duration */}
      <div style={cardStyle}>
        <div style={cardTitleStyle}>Session Duration</div>
        <div style={metricValueStyle}>{formatSessionDuration(stats.sessionStart)}</div>
      </div>

      {/* Longest tool run */}
      {stats.longestToolRun && (
        <div style={cardStyle}>
          <div style={cardTitleStyle}>Longest Tool Run</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              fontSize: '18px',
              color: getToolColor(stats.longestToolRun.toolName),
              background: `${getToolColor(stats.longestToolRun.toolName)}20`,
              padding: '1px 6px',
            }}>
              {stats.longestToolRun.toolName}
            </span>
            <span style={metricValueStyle}>{formatDuration(stats.longestToolRun.duration)}</span>
          </div>
        </div>
      )}

      {/* Permission wait time */}
      {stats.permissionWaitCount > 0 && (
        <div style={cardStyle}>
          <div style={cardTitleStyle}>Total Permission Wait Time</div>
          <div style={metricValueStyle}>{formatDuration(stats.totalPermissionWaitTime)}</div>
        </div>
      )}

      {/* Tool usage bar chart */}
      <div style={cardStyle}>
        <div style={cardTitleStyle}>Tool Usage</div>
        {sortedTools.length === 0 ? (
          <div style={{ fontSize: '16px', color: '#666' }}>No tools used yet.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {sortedTools.map(([toolName, count]) => {
              const barWidth = maxToolCount > 0
                ? (count / maxToolCount) * STATS_BAR_MAX_WIDTH_PX
                : 0
              return (
                <div key={toolName} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{
                    fontSize: '16px',
                    color: '#999',
                    minWidth: 70,
                    textAlign: 'right',
                  }}>
                    {toolName}
                  </span>
                  <div style={{
                    width: barWidth,
                    minWidth: STATS_BAR_HEIGHT_PX / 2,
                    height: STATS_BAR_HEIGHT_PX,
                    background: getToolColor(toolName),
                    opacity: 0.8,
                  }} />
                  <span style={{ fontSize: '16px', color: 'rgba(255,255,255,0.7)' }}>
                    {count}
                  </span>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

export function StatsModal({ isOpen, onClose, events, getAgentStats, getAllStats, tick: _tick, agentLabels }: StatsModalProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [selectedAgentId, setSelectedAgentId] = useState<number | null>(null) // null = "All Agents"

  // Get all agent IDs sorted
  const agentIds = useMemo(() => {
    return [...events.keys()].sort((a, b) => a - b)
  }, [events, _tick])

  // Compute current stats
  const stats = useMemo(() => {
    if (selectedAgentId === null) {
      return getAllStats()
    }
    return getAgentStats(selectedAgentId)
  }, [selectedAgentId, getAgentStats, getAllStats, _tick])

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
          minWidth: 420,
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
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Agent Statistics</span>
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

        {/* Agent selector tabs */}
        <div style={{
          display: 'flex', gap: 4, padding: '4px 10px', marginBottom: '4px',
          flexWrap: 'wrap',
        }}>
          <button
            onClick={() => setSelectedAgentId(null)}
            style={selectedAgentId === null ? tabActiveStyle : tabStyle}
          >
            All Agents
          </button>
          {agentIds.map((id) => (
            <button
              key={id}
              onClick={() => setSelectedAgentId(id)}
              style={selectedAgentId === id ? tabActiveStyle : tabStyle}
            >
              {agentLabels.get(id) || `Agent #${id}`}
            </button>
          ))}
        </div>

        {/* Stats content */}
        <div style={{ padding: '0 10px 10px' }}>
          {agentIds.length === 0 ? (
            <div style={{ padding: '20px 0', fontSize: '20px', color: '#666', textAlign: 'center' }}>
              No agent activity recorded yet.
            </div>
          ) : (
            <StatsContent stats={stats} />
          )}
        </div>
      </div>
    </>
  )
}
