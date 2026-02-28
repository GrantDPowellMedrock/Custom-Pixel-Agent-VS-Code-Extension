import { useState } from 'react'
import type { AlertSettings, AlertHistoryEntry, TimelineEvent, AgentStats } from '../office/types.js'
import { SettingsModal } from './SettingsModal.js'
import { ConsoleModal } from './ConsoleModal.js'
import { AgentManagerModal } from './AgentManagerModal.js'
import { AlertSettingsModal } from './AlertSettingsModal.js'
import { TimelineModal } from './TimelineModal.js'
import { StatsModal } from './StatsModal.js'

interface BottomToolbarProps {
  isEditMode: boolean
  onOpenClaude: () => void
  onToggleEditMode: () => void
  onRefresh: () => void
  isDebugMode: boolean
  onToggleDebugMode: () => void
  showMinimap: boolean
  onToggleMinimap: () => void
  alertSettings: AlertSettings
  onAlertSettingsChange: (settings: AlertSettings) => void
  alertHistory: AlertHistoryEntry[]
  onClearAlertHistory: () => void
  timelineEvents: Map<number, TimelineEvent[]>
  timelineTick: number
  getAgentStats: (id: number) => AgentStats
  getAllStats: () => AgentStats
  agentLabels: Map<number, string>
}

const panelStyle: React.CSSProperties = {
  position: 'absolute',
  bottom: 10,
  left: 10,
  zIndex: 'var(--pixel-controls-z)',
  display: 'flex',
  alignItems: 'center',
  gap: 4,
  background: 'var(--pixel-bg)',
  border: '2px solid var(--pixel-border)',
  borderRadius: 0,
  padding: '4px 6px',
  boxShadow: 'var(--pixel-shadow)',
}

const btnBase: React.CSSProperties = {
  padding: '5px 10px',
  fontSize: '24px',
  color: 'var(--pixel-text)',
  background: 'var(--pixel-btn-bg)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
}

const btnActive: React.CSSProperties = {
  ...btnBase,
  background: 'var(--pixel-active-bg)',
  border: '2px solid var(--pixel-accent)',
}


export function BottomToolbar({
  isEditMode,
  onOpenClaude,
  onToggleEditMode,
  onRefresh,
  isDebugMode,
  onToggleDebugMode,
  showMinimap,
  onToggleMinimap,
  alertSettings,
  onAlertSettingsChange,
  alertHistory,
  onClearAlertHistory,
  timelineEvents,
  timelineTick,
  getAgentStats,
  getAllStats,
  agentLabels,
}: BottomToolbarProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isConsoleOpen, setIsConsoleOpen] = useState(false)
  const [isAgentsOpen, setIsAgentsOpen] = useState(false)
  const [isAlertsOpen, setIsAlertsOpen] = useState(false)
  const [isTimelineOpen, setIsTimelineOpen] = useState(false)
  const [isStatsOpen, setIsStatsOpen] = useState(false)

  return (
    <div style={panelStyle}>
      <button
        onClick={onOpenClaude}
        onMouseEnter={() => setHovered('agent')}
        onMouseLeave={() => setHovered(null)}
        style={{
          ...btnBase,
          padding: '5px 12px',
          background:
            hovered === 'agent'
              ? 'var(--pixel-agent-hover-bg)'
              : 'var(--pixel-agent-bg)',
          border: '2px solid var(--pixel-agent-border)',
          color: 'var(--pixel-agent-text)',
        }}
      >
        + Agent
      </button>
      <button
        onClick={onToggleEditMode}
        onMouseEnter={() => setHovered('edit')}
        onMouseLeave={() => setHovered(null)}
        style={
          isEditMode
            ? { ...btnActive }
            : {
                ...btnBase,
                background: hovered === 'edit' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
              }
        }
        title="Edit office layout"
      >
        Layout
      </button>
      <button
        onClick={onRefresh}
        onMouseEnter={() => setHovered('refresh')}
        onMouseLeave={() => setHovered(null)}
        style={{
          ...btnBase,
          background: hovered === 'refresh' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
        }}
        title="Refresh — re-scan for active agents"
      >
        Refresh
      </button>
      <button
        onClick={() => setIsAgentsOpen((v) => !v)}
        onMouseEnter={() => setHovered('agents')}
        onMouseLeave={() => setHovered(null)}
        style={
          isAgentsOpen
            ? { ...btnActive }
            : {
                ...btnBase,
                background: hovered === 'agents' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
              }
        }
        title="Manage agents — show/hide, rename, remove"
      >
        Agents
      </button>
      <AgentManagerModal
        isOpen={isAgentsOpen}
        onClose={() => setIsAgentsOpen(false)}
      />
      <button
        onClick={() => setIsAlertsOpen((v) => !v)}
        onMouseEnter={() => setHovered('alerts')}
        onMouseLeave={() => setHovered(null)}
        style={
          isAlertsOpen
            ? { ...btnActive }
            : {
                ...btnBase,
                background: hovered === 'alerts' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
              }
        }
        title="Alert settings — configure notifications per event"
      >
        Alerts
      </button>
      <AlertSettingsModal
        isOpen={isAlertsOpen}
        onClose={() => setIsAlertsOpen(false)}
        settings={alertSettings}
        onSettingsChange={onAlertSettingsChange}
      />
      <button
        onClick={() => setIsTimelineOpen((v) => !v)}
        onMouseEnter={() => setHovered('timeline')}
        onMouseLeave={() => setHovered(null)}
        style={
          isTimelineOpen
            ? { ...btnActive }
            : {
                ...btnBase,
                background: hovered === 'timeline' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
              }
        }
        title="Activity timeline — visualize agent activity over time"
      >
        Timeline
      </button>
      <TimelineModal
        isOpen={isTimelineOpen}
        onClose={() => setIsTimelineOpen(false)}
        events={timelineEvents}
        tick={timelineTick}
        agentLabels={agentLabels}
      />
      <button
        onClick={() => setIsStatsOpen((v) => !v)}
        onMouseEnter={() => setHovered('stats')}
        onMouseLeave={() => setHovered(null)}
        style={
          isStatsOpen
            ? { ...btnActive }
            : {
                ...btnBase,
                background: hovered === 'stats' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
              }
        }
        title="Agent statistics — tool usage, active/idle time, turn counts"
      >
        Stats
      </button>
      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        events={timelineEvents}
        getAgentStats={getAgentStats}
        getAllStats={getAllStats}
        tick={timelineTick}
        agentLabels={agentLabels}
      />
      <button
        onClick={() => setIsConsoleOpen((v) => !v)}
        onMouseEnter={() => setHovered('console')}
        onMouseLeave={() => setHovered(null)}
        style={
          isConsoleOpen
            ? { ...btnActive }
            : {
                ...btnBase,
                background: hovered === 'console' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
              }
        }
        title="Console — diagnostic info about tracked agents"
      >
        Console
      </button>
      <ConsoleModal
        isOpen={isConsoleOpen}
        onClose={() => setIsConsoleOpen(false)}
        alertHistory={alertHistory}
        onClearAlertHistory={onClearAlertHistory}
      />
      <div style={{ position: 'relative' }}>
        <button
          onClick={() => setIsSettingsOpen((v) => !v)}
          onMouseEnter={() => setHovered('settings')}
          onMouseLeave={() => setHovered(null)}
          style={
            isSettingsOpen
              ? { ...btnActive }
              : {
                  ...btnBase,
                  background: hovered === 'settings' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
                }
          }
          title="Settings"
        >
          Settings
        </button>
        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          isDebugMode={isDebugMode}
          onToggleDebugMode={onToggleDebugMode}
          showMinimap={showMinimap}
          onToggleMinimap={onToggleMinimap}
        />
      </div>
    </div>
  )
}
