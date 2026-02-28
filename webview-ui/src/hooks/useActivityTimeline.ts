import { useState, useEffect, useRef, useCallback } from 'react'
import type { TimelineEvent, AgentStats } from '../office/types.js'
import { TimelineEventType } from '../office/types.js'
import { TIMELINE_BUFFER_SIZE } from '../constants.js'
import { extractToolName } from '../office/toolUtils.js'

/** Ring-buffer append: keeps at most `maxSize` items, newest at the end */
function appendToBuffer<T>(buffer: T[], item: T, maxSize: number): T[] {
  const next = [...buffer, item]
  if (next.length > maxSize) {
    return next.slice(next.length - maxSize)
  }
  return next
}

export interface ActivityTimelineState {
  /** Map from agentId to their timeline events */
  events: Map<number, TimelineEvent[]>
  /** Get computed stats for a single agent */
  getAgentStats: (id: number) => AgentStats
  /** Get aggregate stats across all agents */
  getAllStats: () => AgentStats
  /** Clear all accumulated history */
  clearHistory: () => void
  /** Tick counter that increments when events change (for reactive re-renders) */
  tick: number
}

function computeStatsFromEvents(events: TimelineEvent[]): AgentStats {
  const toolUseCounts: Record<string, number> = {}
  let turnCount = 0
  let permissionWaitCount = 0
  let totalPermissionWaitTime = 0
  let subagentSpawnCount = 0
  let longestToolRun: { toolName: string; duration: number } | null = null
  let sessionStart = Infinity

  // Track active/idle time from status-change events
  let totalActiveTime = 0
  let totalIdleTime = 0
  let lastStatusTimestamp: number | null = null
  let lastStatusIsActive = false

  // Track permission wait durations
  let permissionStartTime: number | null = null

  // Track turn durations
  let turnStartTime: number | null = null
  const turnDurations: number[] = []

  for (const event of events) {
    if (event.timestamp < sessionStart) {
      sessionStart = event.timestamp
    }

    switch (event.type) {
      case TimelineEventType.TOOL_START: {
        const toolName = event.toolName || 'Unknown'
        toolUseCounts[toolName] = (toolUseCounts[toolName] || 0) + 1

        // If no turn is running, start one
        if (turnStartTime === null) {
          turnStartTime = event.timestamp
        }
        break
      }
      case TimelineEventType.TOOL_DONE: {
        if (event.toolName && event.duration != null) {
          if (longestToolRun === null || event.duration > longestToolRun.duration) {
            longestToolRun = { toolName: event.toolName, duration: event.duration }
          }
        }
        break
      }
      case TimelineEventType.STATUS_CHANGE: {
        const isActive = event.details === 'active'
        if (lastStatusTimestamp !== null) {
          const elapsed = event.timestamp - lastStatusTimestamp
          if (lastStatusIsActive) {
            totalActiveTime += elapsed
          } else {
            totalIdleTime += elapsed
          }
        }
        lastStatusTimestamp = event.timestamp
        lastStatusIsActive = isActive
        break
      }
      case TimelineEventType.PERMISSION_START: {
        permissionWaitCount++
        permissionStartTime = event.timestamp
        break
      }
      case TimelineEventType.PERMISSION_CLEAR: {
        if (permissionStartTime !== null) {
          totalPermissionWaitTime += event.timestamp - permissionStartTime
          permissionStartTime = null
        }
        break
      }
      case TimelineEventType.TURN_COMPLETE: {
        turnCount++
        if (turnStartTime !== null) {
          turnDurations.push(event.timestamp - turnStartTime)
          turnStartTime = null
        }
        break
      }
      case TimelineEventType.SUB_AGENT_SPAWN: {
        subagentSpawnCount++
        break
      }
      case TimelineEventType.SUB_AGENT_COMPLETE: {
        // No additional tracking needed beyond the event itself
        break
      }
    }
  }

  // Account for time since last status event to now
  if (lastStatusTimestamp !== null) {
    const elapsed = Date.now() - lastStatusTimestamp
    if (lastStatusIsActive) {
      totalActiveTime += elapsed
    } else {
      totalIdleTime += elapsed
    }
  }

  // If permission is still pending, add to total
  if (permissionStartTime !== null) {
    totalPermissionWaitTime += Date.now() - permissionStartTime
  }

  const avgTurnDuration = turnDurations.length > 0
    ? turnDurations.reduce((sum, d) => sum + d, 0) / turnDurations.length
    : 0

  return {
    totalActiveTime,
    totalIdleTime,
    turnCount,
    avgTurnDuration,
    toolUseCounts,
    permissionWaitCount,
    totalPermissionWaitTime,
    subagentSpawnCount,
    longestToolRun,
    sessionStart: sessionStart === Infinity ? Date.now() : sessionStart,
  }
}

export function useActivityTimeline(): ActivityTimelineState {
  const eventsRef = useRef<Map<number, TimelineEvent[]>>(new Map())
  const [tick, setTick] = useState(0)

  // Track tool start times for computing duration on tool-done
  const toolStartTimesRef = useRef<Map<string, number>>(new Map())

  const pushEvent = useCallback((event: TimelineEvent) => {
    const map = eventsRef.current
    const existing = map.get(event.agentId) || []
    const updated = appendToBuffer(existing, event, TIMELINE_BUFFER_SIZE)
    map.set(event.agentId, updated)
    setTick(t => t + 1)
  }, [])

  useEffect(() => {
    const handler = (e: MessageEvent) => {
      const msg = e.data
      const now = Date.now()

      if (msg.type === 'agentToolStart') {
        const id = msg.id as number
        const status = msg.status as string
        const toolName = extractToolName(status) || 'Unknown'
        const toolId = msg.toolId as string

        // Track start time for duration computation
        toolStartTimesRef.current.set(`${id}:${toolId}`, now)

        pushEvent({
          type: TimelineEventType.TOOL_START,
          agentId: id,
          timestamp: now,
          toolName,
          details: status,
        })

        // Detect sub-agent spawns from Task tool
        if (status.startsWith('Subtask:')) {
          pushEvent({
            type: TimelineEventType.SUB_AGENT_SPAWN,
            agentId: id,
            timestamp: now,
            details: status.slice('Subtask:'.length).trim(),
          })
        }
      } else if (msg.type === 'agentToolDone') {
        const id = msg.id as number
        const toolId = msg.toolId as string
        const startKey = `${id}:${toolId}`
        const startTime = toolStartTimesRef.current.get(startKey)
        const duration = startTime != null ? now - startTime : undefined
        toolStartTimesRef.current.delete(startKey)

        // Look up tool name from the toolId's status (we store it from agentToolStart)
        // We can extract it from the events history
        const agentEvents = eventsRef.current.get(id) || []
        const startEvent = [...agentEvents].reverse().find(
          ev => ev.type === TimelineEventType.TOOL_START && ev.details?.includes(toolId.substring(0, 8))
        )

        pushEvent({
          type: TimelineEventType.TOOL_DONE,
          agentId: id,
          timestamp: now,
          toolName: startEvent?.toolName,
          duration,
        })
      } else if (msg.type === 'agentStatus') {
        const id = msg.id as number
        const status = msg.status as string

        pushEvent({
          type: TimelineEventType.STATUS_CHANGE,
          agentId: id,
          timestamp: now,
          details: status,
        })

        if (status === 'waiting') {
          pushEvent({
            type: TimelineEventType.TURN_COMPLETE,
            agentId: id,
            timestamp: now,
          })
        }
      } else if (msg.type === 'agentToolPermission') {
        const id = msg.id as number
        pushEvent({
          type: TimelineEventType.PERMISSION_START,
          agentId: id,
          timestamp: now,
        })
      } else if (msg.type === 'agentToolPermissionClear') {
        const id = msg.id as number
        pushEvent({
          type: TimelineEventType.PERMISSION_CLEAR,
          agentId: id,
          timestamp: now,
        })
      } else if (msg.type === 'subagentClear') {
        const id = msg.id as number
        pushEvent({
          type: TimelineEventType.SUB_AGENT_COMPLETE,
          agentId: id,
          timestamp: now,
          details: msg.parentToolId as string,
        })
      } else if (msg.type === 'agentCreated') {
        const id = msg.id as number
        // Record initial status-change to active so timeline starts
        pushEvent({
          type: TimelineEventType.STATUS_CHANGE,
          agentId: id,
          timestamp: now,
          details: 'active',
        })
      } else if (msg.type === 'existingAgents') {
        // Seed timeline entries for pre-existing agents so they appear in Stats/Timeline
        const incoming = msg.agents as number[]
        const info = (msg.agentInfo || {}) as Record<number, { hasActiveTools?: boolean }>
        for (const id of incoming) {
          if (!eventsRef.current.has(id)) {
            const status = info[id]?.hasActiveTools ? 'active' : 'idle'
            pushEvent({
              type: TimelineEventType.STATUS_CHANGE,
              agentId: id,
              timestamp: now,
              details: status,
            })
          }
        }
      }
    }

    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [pushEvent])

  const getAgentStats = useCallback((id: number): AgentStats => {
    const agentEvents = eventsRef.current.get(id) || []
    return computeStatsFromEvents(agentEvents)
  }, [])

  const getAllStats = useCallback((): AgentStats => {
    const allEvents: TimelineEvent[] = []
    for (const events of eventsRef.current.values()) {
      allEvents.push(...events)
    }
    allEvents.sort((a, b) => a.timestamp - b.timestamp)
    return computeStatsFromEvents(allEvents)
  }, [])

  const clearHistory = useCallback(() => {
    eventsRef.current.clear()
    toolStartTimesRef.current.clear()
    setTick(t => t + 1)
  }, [])

  return {
    events: eventsRef.current,
    getAgentStats,
    getAllStats,
    clearHistory,
    tick,
  }
}
