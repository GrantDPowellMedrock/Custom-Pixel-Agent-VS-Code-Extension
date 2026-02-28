import { useState, useEffect, useRef, useCallback } from 'react'
import { vscode } from '../vscodeApi.js'
import type { AgentConsoleEntry, ConsoleData, ProjectGroupInfo } from './ConsoleModal.js'

interface RoomInfo {
  id: string
  name: string
}

interface AgentManagerModalProps {
  isOpen: boolean
  onClose: () => void
  rooms?: RoomInfo[]
  agentRoomAssignments?: Record<number, string>
  activeRoomId?: string
}

function sourceColor(source: string | null): string {
  switch (source) {
    case 'VS': return '#89b4fa'
    case 'T': return '#a6e3a1'
    case 'WSL': return '#fab387'
    default: return '#888'
  }
}

function statusBadge(agent: AgentConsoleEntry): { text: string; color: string; bg: string } {
  if (agent.isError) return { text: 'ERROR', color: '#f38ba8', bg: 'rgba(243,139,168,0.15)' }
  if (agent.hasActiveTools) return { text: 'ACTIVE', color: '#a6e3a1', bg: 'rgba(166,227,161,0.15)' }
  if (agent.isWaiting) return { text: 'WAITING', color: '#cca700', bg: 'rgba(204,167,0,0.15)' }
  return { text: 'IDLE', color: '#888', bg: 'rgba(136,136,136,0.1)' }
}

const rowBase: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 10px',
  borderBottom: '1px solid rgba(255,255,255,0.06)',
}

const btnSmall: React.CSSProperties = {
  padding: '2px 8px',
  fontSize: '18px',
  background: 'var(--pixel-btn-bg)',
  color: 'var(--pixel-text)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
}

/** Build sorted group keys from projectGroups, workspace root first then alphabetical */
function buildSortedGroups(
  projectGroups: ProjectGroupInfo[],
  agents: AgentConsoleEntry[],
): { sortedKeys: string[]; agentsByGroup: Map<string, AgentConsoleEntry[]>; groupInfoMap: Map<string, ProjectGroupInfo> } {
  const groupInfoMap = new Map<string, ProjectGroupInfo>()
  for (const g of projectGroups) {
    groupInfoMap.set(g.label, g)
  }

  // Map agents into their groups
  const agentsByGroup = new Map<string, AgentConsoleEntry[]>()
  // Initialize all groups (even empty ones)
  for (const g of projectGroups) {
    agentsByGroup.set(g.label, [])
  }
  for (const agent of agents) {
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

  return { sortedKeys, agentsByGroup, groupInfoMap }
}

export function AgentManagerModal({ isOpen, onClose, rooms, agentRoomAssignments, activeRoomId }: AgentManagerModalProps) {
  const [data, setData] = useState<ConsoleData | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [hovered, setHovered] = useState<string | null>(null)
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set())
  const inputRef = useRef<HTMLInputElement>(null)
  const groupCheckboxRefs = useRef<Map<string, HTMLInputElement>>(new Map())

  useEffect(() => {
    if (!isOpen) { setEditingId(null); return }
    vscode.postMessage({ type: 'requestConsoleData' })
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'consoleData') setData(e.data.data as ConsoleData)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [isOpen])

  // Auto-refresh every 2s, but PAUSE while editing to prevent input blur
  useEffect(() => {
    if (!isOpen || editingId !== null) return
    const timer = setInterval(() => {
      vscode.postMessage({ type: 'requestConsoleData' })
    }, 2000)
    return () => clearInterval(timer)
  }, [isOpen, editingId])

  useEffect(() => {
    if (editingId !== null) inputRef.current?.focus()
  }, [editingId])

  // Set indeterminate state on group checkboxes
  const setGroupCheckboxRef = useCallback((groupKey: string, el: HTMLInputElement | null) => {
    if (el) {
      groupCheckboxRefs.current.set(groupKey, el)
    } else {
      groupCheckboxRefs.current.delete(groupKey)
    }
  }, [])

  // Update indeterminate state whenever data changes
  useEffect(() => {
    if (!data?.projectGroups) return
    const { sortedKeys, agentsByGroup } = buildSortedGroups(data.projectGroups, data.agents)
    for (const groupKey of sortedKeys) {
      const el = groupCheckboxRefs.current.get(groupKey)
      if (!el) continue
      const groupAgents = agentsByGroup.get(groupKey) || []
      if (groupAgents.length === 0) {
        el.indeterminate = false
        continue
      }
      const visibleCount = groupAgents.filter(a => a.isVisible !== false).length
      const allVisible = visibleCount === groupAgents.length
      const noneVisible = visibleCount === 0
      el.indeterminate = !allVisible && !noneVisible
    }
  }, [data])

  if (!isOpen) return null

  const handleRename = (id: number) => {
    const trimmed = editValue.trim()
    if (trimmed) {
      vscode.postMessage({ type: 'renameAgent', id, label: trimmed })
      if (data) {
        setData({
          ...data,
          agents: data.agents.map(a => a.id === id ? { ...a, label: trimmed } : a),
        })
      }
    }
    setEditingId(null)
  }

  const handleToggleVisibility = (id: number, currentlyVisible: boolean) => {
    vscode.postMessage({ type: 'toggleAgentVisibility', id, visible: !currentlyVisible })
    if (data) {
      setData({
        ...data,
        agents: data.agents.map(a => a.id === id ? { ...a, isVisible: !currentlyVisible } : a),
      })
    }
  }

  const handleToggleGroupVisibility = (groupAgents: AgentConsoleEntry[]) => {
    if (groupAgents.length === 0) return
    const visibleCount = groupAgents.filter(a => a.isVisible !== false).length
    const allVisible = visibleCount === groupAgents.length
    // If all visible → hide all; otherwise → show all
    const newVisible = !allVisible
    for (const agent of groupAgents) {
      const currentlyVisible = agent.isVisible !== false
      if (currentlyVisible !== newVisible) {
        vscode.postMessage({ type: 'toggleAgentVisibility', id: agent.id, visible: newVisible })
      }
    }
    if (data) {
      const ids = new Set(groupAgents.map(a => a.id))
      setData({
        ...data,
        agents: data.agents.map(a => ids.has(a.id) ? { ...a, isVisible: newVisible } : a),
      })
    }
  }

  const handleRemove = (id: number) => {
    vscode.postMessage({ type: 'removeAgentFromConsole', id })
  }

  // Build groups from projectGroups data (includes empty groups)
  const projectGroups = data?.projectGroups || []
  const hasMultipleGroups = projectGroups.length > 1
  const { sortedKeys, agentsByGroup, groupInfoMap } = data
    ? buildSortedGroups(projectGroups, data.agents)
    : { sortedKeys: [] as string[], agentsByGroup: new Map<string, AgentConsoleEntry[]>(), groupInfoMap: new Map<string, ProjectGroupInfo>() }

  const renderAgentRow = (agent: AgentConsoleEntry, indented: boolean) => {
    const st = statusBadge(agent)
    const isEditing = editingId === agent.id
    const hoverKey = `row-${agent.id}`
    const isVisible = agent.isVisible !== false

    return (
      <div
        key={agent.id}
        style={{
          ...rowBase,
          paddingLeft: indented ? 36 : 10,
          opacity: isVisible ? 1 : 0.45,
          background: hovered === hoverKey ? 'rgba(255,255,255,0.03)' : 'transparent',
        }}
        onMouseEnter={() => setHovered(hoverKey)}
        onMouseLeave={() => setHovered(null)}
      >
        {/* Visibility checkbox */}
        <input
          type="checkbox"
          checked={isVisible}
          onChange={() => handleToggleVisibility(agent.id, isVisible)}
          title={isVisible ? 'Hide from office' : 'Show in office'}
          style={{
            width: 18, height: 18,
            cursor: 'pointer',
            accentColor: 'var(--pixel-accent)',
          }}
        />

        {/* Source pill */}
        <span style={{
          fontSize: '16px', fontWeight: 'bold',
          color: sourceColor(agent.source),
          background: `${sourceColor(agent.source)}20`,
          padding: '1px 6px', minWidth: 28, textAlign: 'center',
        }}>
          {agent.source || '?'}
        </span>

        {/* Name (editable) */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {isEditing ? (
            <input
              ref={inputRef}
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleRename(agent.id)
                if (e.key === 'Escape') setEditingId(null)
              }}
              onBlur={() => handleRename(agent.id)}
              style={{
                width: '100%',
                fontSize: '20px',
                background: 'rgba(255,255,255,0.08)',
                color: '#fff',
                border: '1px solid var(--pixel-accent)',
                borderRadius: 0,
                padding: '1px 4px',
                outline: 'none',
                fontFamily: 'inherit',
              }}
            />
          ) : (
            <div
              style={{
                fontSize: '20px',
                color: agent.label ? 'rgba(255,255,255,0.9)' : '#666',
                overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                cursor: 'pointer',
              }}
              onClick={() => { setEditingId(agent.id); setEditValue(agent.label || '') }}
              title="Click to rename"
            >
              {agent.label || '(unnamed)'}
            </div>
          )}
          <div style={{ fontSize: '16px', color: '#555' }}>
            {agent.isHeadless ? 'headless' : 'terminal'}
          </div>
        </div>

        {/* Status badge */}
        <span style={{
          fontSize: '16px', padding: '1px 6px',
          color: st.color, background: st.bg,
        }}>
          {st.text}
        </span>

        {/* Room assignment dropdown */}
        {rooms && rooms.length > 1 && (
          <select
            value={agentRoomAssignments?.[agent.id] || activeRoomId || ''}
            onChange={(e) => {
              e.stopPropagation()
              vscode.postMessage({ type: 'setAgentRoom', agentId: agent.id, roomId: e.target.value })
              // Optimistic update
              if (data && agentRoomAssignments) {
                agentRoomAssignments[agent.id] = e.target.value
              }
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              fontSize: '16px',
              background: 'var(--pixel-btn-bg)',
              color: 'var(--pixel-text)',
              border: '1px solid rgba(255,255,255,0.15)',
              borderRadius: 0,
              padding: '1px 4px',
              cursor: 'pointer',
              fontFamily: 'inherit',
              maxWidth: 100,
            }}
            title="Assign to room"
          >
            {rooms.map(room => (
              <option key={room.id} value={room.id}>{room.name}</option>
            ))}
          </select>
        )}

        {/* Remove */}
        <button
          onClick={() => handleRemove(agent.id)}
          onMouseEnter={() => setHovered(`kill-${agent.id}`)}
          onMouseLeave={() => setHovered(hoverKey)}
          style={{
            ...btnSmall,
            fontSize: '16px',
            color: hovered === `kill-${agent.id}` ? '#f38ba8' : '#888',
            background: hovered === `kill-${agent.id}` ? 'rgba(243,139,168,0.1)' : 'transparent',
            border: 'none',
          }}
          title="Remove agent"
        >
          Remove
        </button>
      </div>
    )
  }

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
          minWidth: 400,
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
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Agents</span>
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
          <div>
            {data.agents.length === 0 && !hasMultipleGroups ? (
              <div style={{ padding: '16px 10px', fontSize: '20px', color: '#666', textAlign: 'center' }}>
                No agents tracked. Use Refresh to scan.
              </div>
            ) : hasMultipleGroups ? (
              // Grouped view with collapsible headers — always show when multiple projects
              sortedKeys.map(groupKey => {
                const groupAgents = agentsByGroup.get(groupKey) || []
                const isCollapsed = collapsedGroups.has(groupKey)
                const info = groupInfoMap.get(groupKey)
                const isRoot = info?.isWorkspaceRoot ?? false
                const visibleCount = groupAgents.filter(a => a.isVisible !== false).length
                const allVisible = groupAgents.length > 0 && visibleCount === groupAgents.length

                return (
                  <div key={groupKey}>
                    {/* Group header */}
                    <div
                      style={{
                        ...rowBase,
                        background: 'rgba(255,255,255,0.02)',
                        borderBottom: '1px solid var(--pixel-border)',
                        userSelect: 'none',
                      }}
                    >
                      {/* Group checkbox */}
                      <input
                        ref={(el) => setGroupCheckboxRef(groupKey, el)}
                        type="checkbox"
                        checked={allVisible}
                        onChange={() => handleToggleGroupVisibility(groupAgents)}
                        disabled={groupAgents.length === 0}
                        title={groupAgents.length === 0 ? 'No agents in this project' : allVisible ? 'Hide all in group' : 'Show all in group'}
                        style={{
                          width: 18, height: 18,
                          cursor: groupAgents.length === 0 ? 'default' : 'pointer',
                          accentColor: 'var(--pixel-accent)',
                          opacity: groupAgents.length === 0 ? 0.3 : 1,
                        }}
                      />
                      {/* Collapse toggle + label */}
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
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          cursor: groupAgents.length > 0 ? 'pointer' : 'default',
                          flex: 1,
                        }}
                      >
                        {groupAgents.length > 0 && (
                          <span style={{ display: 'inline-block', transform: isCollapsed ? 'rotate(0deg)' : 'rotate(90deg)', transition: 'none', fontSize: '12px', color: '#888' }}>
                            {'\u25B6'}
                          </span>
                        )}
                        <span style={{
                          fontWeight: 'bold', fontSize: '20px',
                          color: isRoot ? '#89b4fa' : '#cba6f7',
                          opacity: groupAgents.length === 0 ? 0.5 : 1,
                        }}>
                          {groupKey}
                        </span>
                        <span style={{ color: '#666', fontSize: '16px' }}>
                          ({groupAgents.length})
                        </span>
                      </div>
                    </div>

                    {/* Agent rows */}
                    {!isCollapsed && groupAgents.map(agent => renderAgentRow(agent, true))}
                  </div>
                )
              })
            ) : (
              // Flat view (single group or no groups, no headers needed)
              data.agents.map(agent => renderAgentRow(agent, false))
            )}
          </div>
        )}
      </div>
    </>
  )
}
