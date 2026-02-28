import { useState, useEffect, useRef } from 'react'
import type { AlertSettings, AlertHistoryEntry, TimelineEvent, AgentStats, AmbianceSettings } from '../office/types.js'
import { SettingsModal } from './SettingsModal.js'
import { ConsoleModal } from './ConsoleModal.js'
import { AgentManagerModal } from './AgentManagerModal.js'
import { AlertSettingsModal } from './AlertSettingsModal.js'
import { TimelineModal } from './TimelineModal.js'
import { StatsModal } from './StatsModal.js'
import { ProfileModal } from './ProfileModal.js'
import { RoomManagerModal } from './RoomManagerModal.js'
import type { RoomInfo } from './RoomManagerModal.js'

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
  ambianceSettings: AmbianceSettings
  onAmbianceChange: (settings: AmbianceSettings) => void
  activeAgentNames: Set<string>
  rooms: RoomInfo[]
  activeRoomId: string
  agentRoomAssignments: Record<number, string>
  onSwitchRoom: (roomId: string) => void
  onCreateRoom: () => void
  onDeleteRoom: (roomId: string) => void
  onRenameRoom: (roomId: string, name: string) => void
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

const menuItemStyle: React.CSSProperties = {
  display: 'block',
  width: '100%',
  padding: '5px 10px',
  fontSize: '24px',
  color: 'var(--pixel-text)',
  background: 'var(--pixel-btn-bg)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
  textAlign: 'left',
  whiteSpace: 'nowrap',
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
  ambianceSettings,
  onAmbianceChange,
  activeAgentNames,
  rooms,
  activeRoomId,
  agentRoomAssignments,
  onSwitchRoom,
  onCreateRoom,
  onDeleteRoom,
  onRenameRoom,
}: BottomToolbarProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [isConsoleOpen, setIsConsoleOpen] = useState(false)
  const [isAgentsOpen, setIsAgentsOpen] = useState(false)
  const [isAlertsOpen, setIsAlertsOpen] = useState(false)
  const [isTimelineOpen, setIsTimelineOpen] = useState(false)
  const [isStatsOpen, setIsStatsOpen] = useState(false)
  const [isProfilesOpen, setIsProfilesOpen] = useState(false)
  const [isRoomsOpen, setIsRoomsOpen] = useState(false)
  const [isAgentsMenuOpen, setIsAgentsMenuOpen] = useState(false)

  const agentsMenuRef = useRef<HTMLDivElement>(null)
  const agentsBtnRef = useRef<HTMLButtonElement>(null)

  // Close popup when clicking outside
  useEffect(() => {
    if (!isAgentsMenuOpen) return
    function handleClick(e: MouseEvent) {
      if (
        agentsMenuRef.current && !agentsMenuRef.current.contains(e.target as Node) &&
        agentsBtnRef.current && !agentsBtnRef.current.contains(e.target as Node)
      ) {
        setIsAgentsMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [isAgentsMenuOpen])

  return (
    <div style={panelStyle}>
      {/* Agents button with popup menu */}
      <div style={{ position: 'relative' }}>
        <button
          ref={agentsBtnRef}
          onClick={() => setIsAgentsMenuOpen((v) => !v)}
          onMouseEnter={() => setHovered('agentsMenu')}
          onMouseLeave={() => setHovered(null)}
          style={
            isAgentsMenuOpen
              ? { ...btnActive }
              : {
                  ...btnBase,
                  background: hovered === 'agentsMenu' ? 'var(--pixel-btn-hover-bg)' : btnBase.background,
                }
          }
          title="Agent actions"
        >
          Agents
        </button>
        {isAgentsMenuOpen && (
          <div
            ref={agentsMenuRef}
            style={{
              position: 'absolute',
              bottom: '100%',
              left: 0,
              marginBottom: 4,
              background: 'var(--pixel-bg)',
              border: '2px solid var(--pixel-border)',
              borderRadius: 0,
              padding: '4px',
              boxShadow: 'var(--pixel-shadow)',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            <button
              onClick={() => {
                onOpenClaude()
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-add')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background:
                  hovered === 'menu-add'
                    ? 'var(--pixel-agent-hover-bg)'
                    : 'var(--pixel-agent-bg)',
                border: '2px solid var(--pixel-agent-border)',
                color: 'var(--pixel-agent-text)',
              }}
            >
              + Agent
            </button>
            <button
              onClick={() => {
                setIsAgentsOpen((v) => !v)
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-manage')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background: hovered === 'menu-manage' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
              }}
            >
              Manage Agents
            </button>
            <button
              onClick={() => {
                setIsAlertsOpen((v) => !v)
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-alerts')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background: hovered === 'menu-alerts' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
              }}
            >
              Manage Alerts
            </button>
            <button
              onClick={() => {
                setIsTimelineOpen((v) => !v)
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-timeline')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background: hovered === 'menu-timeline' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
              }}
            >
              Agent Timelines
            </button>
            <button
              onClick={() => {
                setIsStatsOpen((v) => !v)
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-stats')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background: hovered === 'menu-stats' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
              }}
            >
              Agent Stats
            </button>
            <button
              onClick={() => {
                setIsProfilesOpen((v) => !v)
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-profiles')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background: hovered === 'menu-profiles' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
              }}
            >
              Agent Profiles
            </button>
            {rooms.length > 0 && (
              <button
                onClick={() => {
                  setIsRoomsOpen((v) => !v)
                  setIsAgentsMenuOpen(false)
                }}
                onMouseEnter={() => setHovered('menu-rooms')}
                onMouseLeave={() => setHovered(null)}
                style={{
                  ...menuItemStyle,
                  background: hovered === 'menu-rooms' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
                }}
              >
                Manage Rooms
              </button>
            )}
            <button
              onClick={() => {
                setIsConsoleOpen((v) => !v)
                setIsAgentsMenuOpen(false)
              }}
              onMouseEnter={() => setHovered('menu-console')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...menuItemStyle,
                background: hovered === 'menu-console' ? 'var(--pixel-btn-hover-bg)' : menuItemStyle.background,
              }}
            >
              Debug Console
            </button>
          </div>
        )}
      </div>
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
          ambianceSettings={ambianceSettings}
          onAmbianceChange={onAmbianceChange}
        />
      </div>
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
      {/* Modals rendered outside the toolbar buttons */}
      <AgentManagerModal
        isOpen={isAgentsOpen}
        onClose={() => setIsAgentsOpen(false)}
        rooms={rooms}
        agentRoomAssignments={agentRoomAssignments}
        activeRoomId={activeRoomId}
      />
      <AlertSettingsModal
        isOpen={isAlertsOpen}
        onClose={() => setIsAlertsOpen(false)}
        settings={alertSettings}
        onSettingsChange={onAlertSettingsChange}
      />
      <TimelineModal
        isOpen={isTimelineOpen}
        onClose={() => setIsTimelineOpen(false)}
        events={timelineEvents}
        tick={timelineTick}
        agentLabels={agentLabels}
      />
      <StatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        events={timelineEvents}
        getAgentStats={getAgentStats}
        getAllStats={getAllStats}
        tick={timelineTick}
        agentLabels={agentLabels}
      />
      <ConsoleModal
        isOpen={isConsoleOpen}
        onClose={() => setIsConsoleOpen(false)}
        alertHistory={alertHistory}
        onClearAlertHistory={onClearAlertHistory}
      />
      <ProfileModal
        isOpen={isProfilesOpen}
        onClose={() => setIsProfilesOpen(false)}
        activeAgentNames={activeAgentNames}
      />
      <RoomManagerModal
        isOpen={isRoomsOpen}
        onClose={() => setIsRoomsOpen(false)}
        rooms={rooms}
        activeRoomId={activeRoomId}
        onSwitchRoom={onSwitchRoom}
        onCreateRoom={onCreateRoom}
        onDeleteRoom={onDeleteRoom}
        onRenameRoom={onRenameRoom}
      />
    </div>
  )
}
