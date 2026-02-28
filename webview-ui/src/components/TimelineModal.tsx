import { useState, useMemo } from 'react'
import type { TimelineEvent } from '../office/types.js'
import { TimelineEventType } from '../office/types.js'
import {
  TIMELINE_SCALE_5MIN_SEC,
  TIMELINE_SCALE_15MIN_SEC,
  TIMELINE_SCALE_1HR_SEC,
  TIMELINE_SCALE_ALL,
  TIMELINE_ROW_HEIGHT_PX,
  TIMELINE_LABEL_WIDTH_PX,
  TIMELINE_MIN_SEGMENT_WIDTH_PX,
} from '../constants.js'

interface TimelineModalProps {
  isOpen: boolean
  onClose: () => void
  events: Map<number, TimelineEvent[]>
  /** Pass tick to force re-render on event changes */
  tick: number
  /** Agent ID → display name from officeState */
  agentLabels: Map<number, string>
}

/** Color for timeline segments based on event type/status */
const SEGMENT_COLORS = {
  active: '#5ac88c',       // green — tool running
  thinking: '#5a8cff',     // blue — between tools, thinking
  permission: '#cca700',   // amber — permission wait
  idle: '#555',            // gray — idle
  turnBoundary: 'rgba(255, 255, 255, 0.3)',
} as const

interface TimelineSegment {
  startMs: number
  endMs: number
  status: 'active' | 'thinking' | 'permission' | 'idle'
  toolName?: string
  details?: string
}

const TIME_SCALES = [
  { label: '5min', seconds: TIMELINE_SCALE_5MIN_SEC },
  { label: '15min', seconds: TIMELINE_SCALE_15MIN_SEC },
  { label: '1hr', seconds: TIMELINE_SCALE_1HR_SEC },
  { label: 'All', seconds: TIMELINE_SCALE_ALL },
] as const

function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  if (ms < 3_600_000) return `${Math.floor(ms / 60_000)}m ${Math.floor((ms % 60_000) / 1000)}s`
  return `${Math.floor(ms / 3_600_000)}h ${Math.floor((ms % 3_600_000) / 60_000)}m`
}

function formatTimeLabel(ms: number): string {
  const d = new Date(ms)
  return `${d.getHours().toString().padStart(2, '0')}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')}`
}

/** Build timeline segments from raw events */
function buildSegments(events: TimelineEvent[]): { segments: TimelineSegment[]; turnBoundaries: number[] } {
  if (events.length === 0) return { segments: [], turnBoundaries: [] }

  const sorted = [...events].sort((a, b) => a.timestamp - b.timestamp)
  const segments: TimelineSegment[] = []
  const turnBoundaries: number[] = []

  let currentStatus: 'active' | 'thinking' | 'permission' | 'idle' = 'idle'
  let segmentStart = sorted[0].timestamp
  let currentToolName: string | undefined

  for (const event of sorted) {
    let newStatus: 'active' | 'thinking' | 'permission' | 'idle' = currentStatus
    let newToolName: string | undefined = currentToolName

    switch (event.type) {
      case TimelineEventType.TOOL_START:
        newStatus = 'active'
        newToolName = event.toolName
        break
      case TimelineEventType.TOOL_DONE:
        newStatus = 'thinking'
        newToolName = undefined
        break
      case TimelineEventType.STATUS_CHANGE:
        if (event.details === 'active') {
          newStatus = 'thinking'
        } else if (event.details === 'waiting') {
          newStatus = 'idle'
        } else {
          newStatus = 'idle'
        }
        newToolName = undefined
        break
      case TimelineEventType.PERMISSION_START:
        newStatus = 'permission'
        break
      case TimelineEventType.PERMISSION_CLEAR:
        newStatus = 'thinking'
        break
      case TimelineEventType.TURN_COMPLETE:
        turnBoundaries.push(event.timestamp)
        newStatus = 'idle'
        newToolName = undefined
        break
      case TimelineEventType.SUB_AGENT_SPAWN:
      case TimelineEventType.SUB_AGENT_COMPLETE:
        // These don't change the timeline segment status
        break
    }

    if (newStatus !== currentStatus || newToolName !== currentToolName) {
      // Close current segment
      if (event.timestamp > segmentStart) {
        segments.push({
          startMs: segmentStart,
          endMs: event.timestamp,
          status: currentStatus,
          toolName: currentToolName,
        })
      }
      currentStatus = newStatus
      currentToolName = newToolName
      segmentStart = event.timestamp
    }
  }

  // Close final segment up to now
  const now = Date.now()
  if (now > segmentStart) {
    segments.push({
      startMs: segmentStart,
      endMs: now,
      status: currentStatus,
      toolName: currentToolName,
    })
  }

  return { segments, turnBoundaries }
}

const btnBase: React.CSSProperties = {
  padding: '3px 10px',
  fontSize: '18px',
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

export function TimelineModal({ isOpen, onClose, events, tick: _tick, agentLabels }: TimelineModalProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [selectedScale, setSelectedScale] = useState(TIMELINE_SCALE_5MIN_SEC)
  const [tooltip, setTooltip] = useState<{ x: number; y: number; text: string } | null>(null)

  // Get all agent IDs sorted
  const agentIds = useMemo(() => {
    return [...events.keys()].sort((a, b) => a - b)
  }, [events, _tick])

  // Use provided labels with fallback to "Agent #N"
  const resolvedLabels = useMemo(() => {
    const labels = new Map<number, string>()
    for (const id of agentIds) {
      labels.set(id, agentLabels.get(id) || `Agent #${id}`)
    }
    return labels
  }, [agentIds, agentLabels])

  // Compute time window
  const now = Date.now()
  const windowStart = selectedScale === TIMELINE_SCALE_ALL
    ? (() => {
        let earliest = now
        for (const evts of events.values()) {
          if (evts.length > 0 && evts[0].timestamp < earliest) {
            earliest = evts[0].timestamp
          }
        }
        return earliest
      })()
    : now - selectedScale * 1000
  const windowEnd = now
  const windowDurationMs = windowEnd - windowStart

  // Build segments for each agent
  const agentSegments = useMemo(() => {
    const result = new Map<number, { segments: TimelineSegment[]; turnBoundaries: number[] }>()
    for (const id of agentIds) {
      const agentEvents = events.get(id) || []
      result.set(id, buildSegments(agentEvents))
    }
    return result
  }, [agentIds, events, _tick])

  // Generate time axis labels
  const timeLabels = useMemo(() => {
    const labels: Array<{ time: number; label: string }> = []
    if (windowDurationMs <= 0) return labels

    // Aim for ~5-8 labels
    const stepOptions = [5_000, 10_000, 30_000, 60_000, 120_000, 300_000, 600_000, 1_800_000, 3_600_000]
    let step = stepOptions[0]
    for (const s of stepOptions) {
      if (windowDurationMs / s <= 10) {
        step = s
        break
      }
    }

    const firstTick = Math.ceil(windowStart / step) * step
    for (let t = firstTick; t <= windowEnd; t += step) {
      labels.push({ time: t, label: formatTimeLabel(t) })
    }
    return labels
  }, [windowStart, windowEnd, windowDurationMs])

  if (!isOpen) return null

  const timelineWidth = 500

  const toX = (timestamp: number): number => {
    if (windowDurationMs <= 0) return 0
    return ((timestamp - windowStart) / windowDurationMs) * timelineWidth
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
          minWidth: 600,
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
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Activity Timeline</span>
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

        {/* Time scale buttons */}
        <div style={{
          display: 'flex', gap: 4, padding: '4px 10px', marginBottom: '4px',
        }}>
          {TIME_SCALES.map((scale) => (
            <button
              key={scale.label}
              onClick={() => setSelectedScale(scale.seconds)}
              style={selectedScale === scale.seconds ? btnActive : btnBase}
            >
              {scale.label}
            </button>
          ))}
        </div>

        {/* Legend */}
        <div style={{
          display: 'flex', gap: 12, padding: '2px 10px 6px', fontSize: '16px', color: '#999',
        }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, background: SEGMENT_COLORS.active }} />
            Active
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, background: SEGMENT_COLORS.thinking }} />
            Thinking
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, background: SEGMENT_COLORS.permission }} />
            Permission
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ display: 'inline-block', width: 10, height: 10, background: SEGMENT_COLORS.idle }} />
            Idle
          </span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{ display: 'inline-block', width: 1, height: 10, background: SEGMENT_COLORS.turnBoundary }} />
            Turn
          </span>
        </div>

        {/* Timeline area */}
        {agentIds.length === 0 ? (
          <div style={{ padding: '20px 10px', fontSize: '20px', color: '#666', textAlign: 'center' }}>
            No agent activity recorded yet.
          </div>
        ) : (
          <div style={{ position: 'relative', padding: '0 10px 10px' }}>
            {/* Agent rows */}
            {agentIds.map((id) => {
              const data = agentSegments.get(id)
              const segments = data?.segments || []
              const turnBoundaries = data?.turnBoundaries || []
              const label = resolvedLabels.get(id) || `#${id}`

              return (
                <div
                  key={id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    height: TIMELINE_ROW_HEIGHT_PX,
                    borderBottom: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  {/* Agent label */}
                  <div style={{
                    width: TIMELINE_LABEL_WIDTH_PX,
                    flexShrink: 0,
                    fontSize: '16px',
                    color: 'rgba(255,255,255,0.7)',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    paddingRight: 8,
                  }}>
                    {label}
                  </div>

                  {/* Timeline bar */}
                  <div
                    style={{
                      position: 'relative',
                      flex: 1,
                      height: TIMELINE_ROW_HEIGHT_PX - 8,
                      background: 'rgba(255,255,255,0.03)',
                      overflow: 'hidden',
                    }}
                  >
                    {/* Segments */}
                    {segments.map((seg, i) => {
                      const left = toX(Math.max(seg.startMs, windowStart))
                      const right = toX(Math.min(seg.endMs, windowEnd))
                      const width = Math.max(right - left, TIMELINE_MIN_SEGMENT_WIDTH_PX)

                      if (right < 0 || left > timelineWidth) return null

                      const segKey = `seg-${id}-${i}`
                      return (
                        <div
                          key={segKey}
                          style={{
                            position: 'absolute',
                            left: `${(left / timelineWidth) * 100}%`,
                            width: `${(width / timelineWidth) * 100}%`,
                            top: 0,
                            bottom: 0,
                            background: SEGMENT_COLORS[seg.status],
                            opacity: hovered === segKey ? 1 : 0.8,
                            cursor: 'pointer',
                          }}
                          onMouseEnter={(e) => {
                            setHovered(segKey)
                            const duration = seg.endMs - seg.startMs
                            const text = [
                              seg.status.charAt(0).toUpperCase() + seg.status.slice(1),
                              seg.toolName ? `Tool: ${seg.toolName}` : null,
                              `Duration: ${formatDuration(duration)}`,
                              `${formatTimeLabel(seg.startMs)} - ${formatTimeLabel(seg.endMs)}`,
                            ].filter(Boolean).join('\n')
                            setTooltip({
                              x: e.clientX,
                              y: e.clientY,
                              text,
                            })
                          }}
                          onMouseMove={(e) => {
                            if (hovered === segKey) {
                              setTooltip(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null)
                            }
                          }}
                          onMouseLeave={() => {
                            setHovered(null)
                            setTooltip(null)
                          }}
                        />
                      )
                    })}

                    {/* Turn boundaries */}
                    {turnBoundaries.map((t, i) => {
                      const x = toX(t)
                      if (x < 0 || x > timelineWidth) return null
                      return (
                        <div
                          key={`turn-${id}-${i}`}
                          style={{
                            position: 'absolute',
                            left: `${(x / timelineWidth) * 100}%`,
                            top: 0,
                            width: 1,
                            height: '100%',
                            background: SEGMENT_COLORS.turnBoundary,
                            pointerEvents: 'none',
                          }}
                        />
                      )
                    })}
                  </div>
                </div>
              )
            })}

            {/* Time axis */}
            <div style={{
              display: 'flex',
              alignItems: 'flex-start',
              marginLeft: TIMELINE_LABEL_WIDTH_PX,
              height: 20,
              position: 'relative',
              borderTop: '1px solid rgba(255,255,255,0.1)',
            }}>
              {timeLabels.map((tl, i) => {
                const x = toX(tl.time)
                if (x < 0 || x > timelineWidth) return null
                return (
                  <div
                    key={i}
                    style={{
                      position: 'absolute',
                      left: `${(x / timelineWidth) * 100}%`,
                      transform: 'translateX(-50%)',
                      fontSize: '12px',
                      color: '#666',
                      whiteSpace: 'nowrap',
                      paddingTop: 2,
                    }}
                  >
                    {tl.label}
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {/* Tooltip */}
        {tooltip && (
          <div
            style={{
              position: 'fixed',
              left: tooltip.x + 12,
              top: tooltip.y - 10,
              zIndex: 100,
              background: 'var(--pixel-bg)',
              border: '2px solid var(--pixel-border)',
              borderRadius: 0,
              padding: '4px 8px',
              boxShadow: 'var(--pixel-shadow)',
              fontSize: '14px',
              color: 'rgba(255,255,255,0.9)',
              whiteSpace: 'pre-line',
              pointerEvents: 'none',
            }}
          >
            {tooltip.text}
          </div>
        )}
      </div>
    </>
  )
}
