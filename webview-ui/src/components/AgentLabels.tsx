import { useState, useEffect, useRef } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import type { SubagentCharacter } from '../hooks/useExtensionMessages.js'
import type { ToolActivity } from '../office/types.js'
import { TILE_SIZE, CharacterState } from '../office/types.js'
import { extractToolName } from '../office/toolUtils.js'

interface AgentLabelsProps {
  officeState: OfficeState
  agents: number[]
  agentStatuses: Record<number, string>
  agentTools: Record<number, ToolActivity[]>
  containerRef: React.RefObject<HTMLDivElement | null>
  zoom: number
  panRef: React.RefObject<{ x: number; y: number }>
  subagentCharacters: SubagentCharacter[]
  pinnedNameIds: Set<number>
}

/** Format idle duration as X.Xs */
function formatIdleTime(idleSince: number, now: number): string {
  const elapsed = Math.max(0, now - idleSince) / 1000
  return `IDLE: ${elapsed.toFixed(1)}s`
}

/** Get a short status string for the label */
function getStatusText(
  id: number,
  agentStatuses: Record<number, string>,
  agentTools: Record<number, ToolActivity[]>,
  isActive: boolean,
  idleSince: number | null,
  now: number,
): string {
  // Check waiting status BEFORE idle timer — waiting is a distinct state
  const status = agentStatuses[id]
  if (status === 'waiting') return 'WAITING'

  // If idle with timer (and not waiting), show incrementing idle counter
  if (!isActive && idleSince !== null) {
    return formatIdleTime(idleSince, now)
  }

  // Active: check for tool activity
  const tools = agentTools[id]
  if (tools && tools.length > 0) {
    const activeTool = [...tools].reverse().find((t) => !t.done)
    if (activeTool) {
      if (activeTool.permissionWait) return 'approval...'
      const toolName = extractToolName(activeTool.status)
      return toolName || activeTool.status
    }
    // All tools done but agent still active
    if (isActive) {
      const lastTool = tools[tools.length - 1]
      if (lastTool) {
        const toolName = extractToolName(lastTool.status)
        return toolName || lastTool.status
      }
    }
  }

  if (isActive) return 'working...'
  return 'idle'
}

export function AgentLabels({
  officeState,
  agents,
  agentStatuses,
  agentTools,
  containerRef,
  zoom,
  panRef,
  subagentCharacters,
  pinnedNameIds,
}: AgentLabelsProps) {
  const nowRef = useRef(0)
  const [, setTick] = useState(0)
  useEffect(() => {
    let rafId = 0
    const tick = () => {
      nowRef.current = Date.now()
      setTick((n) => n + 1)
      rafId = requestAnimationFrame(tick)
    }
    rafId = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(rafId)
  }, [])

  const el = containerRef.current
  if (!el) return null
  const rect = el.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  const canvasW = Math.round(rect.width * dpr)
  const canvasH = Math.round(rect.height * dpr)
  const layout = officeState.getLayout()
  const mapW = layout.cols * TILE_SIZE * zoom
  const mapH = layout.rows * TILE_SIZE * zoom
  const deviceOffsetX = Math.floor((canvasW - mapW) / 2) + Math.round(panRef.current.x)
  const deviceOffsetY = Math.floor((canvasH - mapH) / 2) + Math.round(panRef.current.y)

  // Build sub-agent label lookup
  const subLabelMap = new Map<number, string>()
  for (const sub of subagentCharacters) {
    subLabelMap.set(sub.id, sub.label)
  }

  // All character IDs to render labels for (regular agents + sub-agents)
  const allIds = [...agents, ...subagentCharacters.map((s) => s.id)]
  const now = nowRef.current

  // Skip agents that are currently hovered or selected (ToolOverlay handles those)
  const selectedId = officeState.selectedAgentId
  const hoveredId = officeState.hoveredAgentId

  return (
    <>
      {allIds.map((id) => {
        // Only show pinned names
        if (!pinnedNameIds.has(id)) return null

        // Don't show pinned label when ToolOverlay is already visible for this agent
        if (id === selectedId || id === hoveredId) return null

        const ch = officeState.characters.get(id)
        if (!ch) return null

        // Character position: device pixels → CSS pixels (follow sitting offset)
        const sittingOffset = ch.state === CharacterState.TYPE ? 6 : 0
        const screenX = (deviceOffsetX + ch.x * zoom) / dpr
        const screenY = (deviceOffsetY + (ch.y + sittingOffset - 24) * zoom) / dpr

        const isSub = ch.isSubagent
        const labelText = subLabelMap.get(id) || ch.label || `Agent #${id}`
        const sourceTag = ch.source
        const statusText = isSub
          ? (subLabelMap.get(id) || 'subtask')
          : getStatusText(id, agentStatuses, agentTools, ch.isActive, ch.idleSince, now)

        // Color the status text based on state
        const isIdle = !ch.isActive && ch.idleSince !== null
        const isWaiting = agentStatuses[id] === 'waiting'
        let statusColor = 'var(--vscode-foreground)'
        if (isIdle) {
          statusColor = 'var(--pixel-status-idle, #888)'
        } else if (isWaiting) {
          statusColor = 'var(--pixel-status-permission, #cca700)'
        }

        return (
          <div
            key={id}
            style={{
              position: 'absolute',
              left: screenX,
              top: screenY - 20,
              transform: 'translateX(-50%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              pointerEvents: 'none',
              zIndex: 40,
              opacity: 0.6,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 0,
                background: 'var(--pixel-bg)',
                border: '2px solid var(--pixel-border)',
                borderRadius: 0,
                padding: '3px 8px',
                boxShadow: 'var(--pixel-shadow)',
                whiteSpace: 'nowrap',
                fontSize: isSub ? '16px' : '18px',
                fontStyle: isSub ? 'italic' : undefined,
                color: 'var(--vscode-foreground)',
              }}
            >
              {sourceTag && !isSub && (
                <>
                  <span style={{ color: 'var(--pixel-accent, #89b4fa)', fontWeight: 'bold' }}>
                    {sourceTag}
                  </span>
                  <span style={{ margin: '0 5px', opacity: 0.4 }}>|</span>
                </>
              )}
              <span>{labelText}</span>
              <span style={{ margin: '0 5px', opacity: 0.4 }}>|</span>
              <span style={{ color: statusColor }}>
                {statusText}
              </span>
            </div>
          </div>
        )
      })}
    </>
  )
}
