import { useState, useEffect, useRef } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import type { OfficeLayout, ToolActivity, AlertEventType, AlertSettings, AmbianceSettings } from '../office/types.js'
import { AlertEventType as AET } from '../office/types.js'
import { extractToolName } from '../office/toolUtils.js'
import { migrateLayoutColors } from '../office/layout/layoutSerializer.js'
import { buildDynamicCatalog } from '../office/layout/furnitureCatalog.js'
import { setFloorSprites } from '../office/floorTiles.js'
import { setWallSprites } from '../office/wallTiles.js'
import { setCharacterTemplates } from '../office/sprites/spriteData.js'
import { vscode } from '../vscodeApi.js'
import { playDoneSound, setSoundEnabled } from '../notificationSound.js'
import { EmoteType } from '../office/types.js'
import {
  EMOTE_CELEBRATION_DURATION_SEC,
  EMOTE_CONFUSION_DURATION_SEC,
  EMOTE_LIGHTBULB_DURATION_SEC,
  EMOTE_WAVE_DURATION_SEC,
  EMOTE_HIGH_FIVE_DURATION_SEC,
  MATRIX_EFFECT_DURATION_SEC,
} from '../constants.js'

export interface SubagentCharacter {
  id: number
  parentAgentId: number
  parentToolId: string
  label: string
}

export interface FurnitureAsset {
  id: string
  name: string
  label: string
  category: string
  file: string
  width: number
  height: number
  footprintW: number
  footprintH: number
  isDesk: boolean
  canPlaceOnWalls: boolean
  partOfGroup?: boolean
  groupId?: string
  canPlaceOnSurfaces?: boolean
  backgroundTiles?: number
}

export interface RoomInfo {
  id: string
  name: string
}

export interface RoomState {
  rooms: RoomInfo[]
  activeRoomId: string
  agentRoomAssignments: Record<number, string>
}

export interface ExtensionMessageState {
  agents: number[]
  selectedAgent: number | null
  agentTools: Record<number, ToolActivity[]>
  agentStatuses: Record<number, string>
  subagentTools: Record<number, Record<string, ToolActivity[]>>
  subagentCharacters: SubagentCharacter[]
  layoutReady: boolean
  loadedAssets?: { catalog: FurnitureAsset[]; sprites: Record<string, string[][]> }
  labelTick: number
  roomState: RoomState
}

function saveAgentSeats(os: OfficeState): void {
  const seats: Record<number, { palette: number; hueShift: number; seatId: string | null }> = {}
  for (const ch of os.characters.values()) {
    if (ch.isSubagent) continue
    seats[ch.id] = { palette: ch.palette, hueShift: ch.hueShift, seatId: ch.seatId }
  }
  vscode.postMessage({ type: 'saveAgentSeats', seats })
}

function getAgentName(os: OfficeState, id: number): string {
  const ch = os.characters.get(id)
  return ch?.label || `Agent #${id}`
}

export function useExtensionMessages(
  getOfficeState: () => OfficeState,
  onLayoutLoaded?: (layout: OfficeLayout) => void,
  isEditDirty?: () => boolean,
  fireAlert?: (eventType: AlertEventType, agentId: number, agentName: string, message: string) => void,
  onAlertSettingsLoaded?: (settings: AlertSettings) => void,
  onPinnedAgentIdsLoaded?: (ids: number[]) => void,
  onAmbianceSettingsLoaded?: (settings: AmbianceSettings) => void,
  onMinimapEnabledLoaded?: (enabled: boolean) => void,
): ExtensionMessageState {
  const [agents, setAgents] = useState<number[]>([])
  const [selectedAgent, setSelectedAgent] = useState<number | null>(null)
  const [agentTools, setAgentTools] = useState<Record<number, ToolActivity[]>>({})
  const [agentStatuses, setAgentStatuses] = useState<Record<number, string>>({})
  const [subagentTools, setSubagentTools] = useState<Record<number, Record<string, ToolActivity[]>>>({})
  const [subagentCharacters, setSubagentCharacters] = useState<SubagentCharacter[]>([])
  const [layoutReady, setLayoutReady] = useState(false)
  const [loadedAssets, setLoadedAssets] = useState<{ catalog: FurnitureAsset[]; sprites: Record<string, string[][]> } | undefined>()
  const [labelTick, setLabelTick] = useState(0)
  const [roomState, setRoomState] = useState<RoomState>({ rooms: [], activeRoomId: '', agentRoomAssignments: {} })

  // Track whether initial layout has been loaded (ref to avoid re-render)
  const layoutReadyRef = useRef(false)

  // Refs for alert callbacks so the effect closure always has the latest
  const fireAlertRef = useRef(fireAlert)
  fireAlertRef.current = fireAlert
  const onAlertSettingsLoadedRef = useRef(onAlertSettingsLoaded)
  onAlertSettingsLoadedRef.current = onAlertSettingsLoaded
  const onPinnedAgentIdsLoadedRef = useRef(onPinnedAgentIdsLoaded)
  onPinnedAgentIdsLoadedRef.current = onPinnedAgentIdsLoaded
  const onAmbianceSettingsLoadedRef = useRef(onAmbianceSettingsLoaded)
  onAmbianceSettingsLoadedRef.current = onAmbianceSettingsLoaded
  const onMinimapEnabledLoadedRef = useRef(onMinimapEnabledLoaded)
  onMinimapEnabledLoadedRef.current = onMinimapEnabledLoaded

  useEffect(() => {
    // Buffer agents from existingAgents until layout is loaded
    let pendingAgents: Array<{ id: number; palette?: number; hueShift?: number; seatId?: string; label?: string | null; source?: string | null; hasActiveTools?: boolean }> = []

    const handler = (e: MessageEvent) => {
      const msg = e.data
      const os = getOfficeState()

      if (msg.type === 'layoutLoaded') {
        // Skip external layout updates while editor has unsaved changes
        if (layoutReadyRef.current && isEditDirty?.()) {
          console.log('[Webview] Skipping external layout update — editor has unsaved changes')
          return
        }
        const rawLayout = msg.layout as OfficeLayout | null
        const layout = rawLayout && rawLayout.version === 1 ? migrateLayoutColors(rawLayout) : null
        if (layout) {
          os.rebuildFromLayout(layout)
          onLayoutLoaded?.(layout)
        } else {
          // Default layout — snapshot whatever OfficeState built
          onLayoutLoaded?.(os.getLayout())
        }
        // Add buffered agents now that layout (and seats) are correct
        for (const p of pendingAgents) {
          os.addAgent(p.id, p.palette, p.hueShift, p.seatId, true)
          if (p.label) { os.setAgentLabel(p.id, p.label) }
          if (p.source) { os.setAgentSource(p.id, p.source) }
          // Agents without active tools should start idle (not "working...")
          if (!p.hasActiveTools) { os.setAgentActive(p.id, false) }
        }
        pendingAgents = []
        layoutReadyRef.current = true
        setLayoutReady(true)
        if (os.characters.size > 0) {
          saveAgentSeats(os)
        }
      } else if (msg.type === 'agentCreated') {
        const id = msg.id as number
        setAgents((prev) => (prev.includes(id) ? prev : [...prev, id]))
        setSelectedAgent(id)
        os.addAgent(id)
        saveAgentSeats(os)
        // Show wave emote after spawn matrix effect completes
        setTimeout(() => os.showEmote(id, EmoteType.WAVE, EMOTE_WAVE_DURATION_SEC), MATRIX_EFFECT_DURATION_SEC * 1000)
        fireAlertRef.current?.(AET.AGENT_CREATED, id, getAgentName(os, id), 'Agent joined the office')
      } else if (msg.type === 'agentClosed') {
        const id = msg.id as number
        const name = getAgentName(os, id)
        setAgents((prev) => prev.filter((a) => a !== id))
        setSelectedAgent((prev) => (prev === id ? null : prev))
        setAgentTools((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
        setAgentStatuses((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
        setSubagentTools((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
        // Remove all sub-agent characters belonging to this agent
        os.removeAllSubagents(id)
        setSubagentCharacters((prev) => prev.filter((s) => s.parentAgentId !== id))
        os.removeAgent(id)
        fireAlertRef.current?.(AET.AGENT_REMOVED, id, name, 'Agent left the office')
      } else if (msg.type === 'existingAgents') {
        const incoming = msg.agents as number[]
        const meta = (msg.agentMeta || {}) as Record<number, { palette?: number; hueShift?: number; seatId?: string }>
        const info = (msg.agentInfo || {}) as Record<number, { label?: string | null; source?: string | null; hasActiveTools?: boolean; isError?: boolean }>
        // Buffer agents — they'll be added in layoutLoaded after seats are built
        for (const id of incoming) {
          const m = meta[id]
          const i = info[id]
          // Skip error agents (e.g. JSONL file not found) — don't create sprites
          if (i?.isError) continue
          pendingAgents.push({ id, palette: m?.palette, hueShift: m?.hueShift, seatId: m?.seatId, label: i?.label, source: i?.source, hasActiveTools: i?.hasActiveTools })
        }
        // Only add non-error agents to the visible agent list
        const validIds = incoming.filter(id => !info[id]?.isError)
        setAgents((prev) => {
          const ids = new Set(prev)
          const merged = [...prev]
          for (const id of validIds) {
            if (!ids.has(id)) {
              merged.push(id)
            }
          }
          return merged.sort((a, b) => a - b)
        })
      } else if (msg.type === 'agentToolStart') {
        const id = msg.id as number
        const toolId = msg.toolId as string
        const status = msg.status as string
        setAgentTools((prev) => {
          const list = prev[id] || []
          if (list.some((t) => t.toolId === toolId)) return prev
          return { ...prev, [id]: [...list, { toolId, status, done: false }] }
        })
        const toolName = extractToolName(status)
        os.setAgentTool(id, toolName)
        os.setAgentActive(id, true)
        os.clearPermissionBubble(id)
        // Create sub-agent character for Task tool subtasks
        if (status.startsWith('Subtask:')) {
          const label = status.slice('Subtask:'.length).trim()
          const subId = os.addSubagent(id, toolId)
          setSubagentCharacters((prev) => {
            if (prev.some((s) => s.id === subId)) return prev
            return [...prev, { id: subId, parentAgentId: id, parentToolId: toolId, label }]
          })
          fireAlertRef.current?.(AET.SUBAGENT_SPAWNED, id, getAgentName(os, id), `Sub-agent spawned: ${label}`)
        }
      } else if (msg.type === 'agentToolDone') {
        const id = msg.id as number
        const toolId = msg.toolId as string
        setAgentTools((prev) => {
          const list = prev[id]
          if (!list) return prev
          return {
            ...prev,
            [id]: list.map((t) => (t.toolId === toolId ? { ...t, done: true } : t)),
          }
        })
      } else if (msg.type === 'agentToolsClear') {
        const id = msg.id as number
        setAgentTools((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
        setSubagentTools((prev) => {
          if (!(id in prev)) return prev
          const next = { ...prev }
          delete next[id]
          return next
        })
        // Remove all sub-agent characters belonging to this agent
        os.removeAllSubagents(id)
        setSubagentCharacters((prev) => prev.filter((s) => s.parentAgentId !== id))
        os.setAgentTool(id, null)
        os.clearPermissionBubble(id)
      } else if (msg.type === 'agentSelected') {
        const id = msg.id as number
        setSelectedAgent(id)
      } else if (msg.type === 'agentLabel') {
        const id = msg.id as number
        const label = msg.label as string
        os.setAgentLabel(id, label)
        setLabelTick(t => t + 1)
      } else if (msg.type === 'agentSource') {
        const id = msg.id as number
        const source = msg.source as string
        os.setAgentSource(id, source)
        setLabelTick(t => t + 1)
      } else if (msg.type === 'agentStatus') {
        const id = msg.id as number
        const status = msg.status as string
        setAgentStatuses((prev) => {
          if (status === 'active') {
            if (!(id in prev)) return prev
            const next = { ...prev }
            delete next[id]
            return next
          }
          return { ...prev, [id]: status }
        })
        os.setAgentActive(id, status === 'active')
        if (status === 'waiting') {
          os.showWaitingBubble(id)
          os.showEmote(id, EmoteType.CELEBRATION, EMOTE_CELEBRATION_DURATION_SEC)
          playDoneSound()
          fireAlertRef.current?.(AET.TURN_COMPLETE, id, getAgentName(os, id), 'Turn complete — waiting for input')
        } else if (status === 'active') {
          // Show lightbulb when waking from idle
          const ch = os.characters.get(id)
          if (ch && ch.idleSince !== null) {
            os.showEmote(id, EmoteType.LIGHTBULB, EMOTE_LIGHTBULB_DURATION_SEC)
          }
        }
      } else if (msg.type === 'agentToolPermission') {
        const id = msg.id as number
        setAgentTools((prev) => {
          const list = prev[id]
          if (!list) return prev
          return {
            ...prev,
            [id]: list.map((t) => (t.done ? t : { ...t, permissionWait: true })),
          }
        })
        os.showPermissionBubble(id)
        os.showEmote(id, EmoteType.CONFUSION, EMOTE_CONFUSION_DURATION_SEC)
        fireAlertRef.current?.(AET.PERMISSION_NEEDED, id, getAgentName(os, id), 'Permission required')
      } else if (msg.type === 'subagentToolPermission') {
        const id = msg.id as number
        const parentToolId = msg.parentToolId as string
        // Show permission bubble on the sub-agent character
        const subId = os.getSubagentId(id, parentToolId)
        if (subId !== null) {
          os.showPermissionBubble(subId)
        }
      } else if (msg.type === 'agentToolPermissionClear') {
        const id = msg.id as number
        setAgentTools((prev) => {
          const list = prev[id]
          if (!list) return prev
          const hasPermission = list.some((t) => t.permissionWait)
          if (!hasPermission) return prev
          return {
            ...prev,
            [id]: list.map((t) => (t.permissionWait ? { ...t, permissionWait: false } : t)),
          }
        })
        os.clearPermissionBubble(id)
        os.clearEmote(id)
        // Also clear permission bubbles and emotes on all sub-agent characters of this parent
        for (const [subId, meta] of os.subagentMeta) {
          if (meta.parentAgentId === id) {
            os.clearPermissionBubble(subId)
            os.clearEmote(subId)
          }
        }
      } else if (msg.type === 'subagentToolStart') {
        const id = msg.id as number
        const parentToolId = msg.parentToolId as string
        const toolId = msg.toolId as string
        const status = msg.status as string
        setSubagentTools((prev) => {
          const agentSubs = prev[id] || {}
          const list = agentSubs[parentToolId] || []
          if (list.some((t) => t.toolId === toolId)) return prev
          return { ...prev, [id]: { ...agentSubs, [parentToolId]: [...list, { toolId, status, done: false }] } }
        })
        // Update sub-agent character's tool and active state
        const subId = os.getSubagentId(id, parentToolId)
        if (subId !== null) {
          const subToolName = extractToolName(status)
          os.setAgentTool(subId, subToolName)
          os.setAgentActive(subId, true)
        }
      } else if (msg.type === 'subagentToolDone') {
        const id = msg.id as number
        const parentToolId = msg.parentToolId as string
        const toolId = msg.toolId as string
        setSubagentTools((prev) => {
          const agentSubs = prev[id]
          if (!agentSubs) return prev
          const list = agentSubs[parentToolId]
          if (!list) return prev
          return {
            ...prev,
            [id]: { ...agentSubs, [parentToolId]: list.map((t) => (t.toolId === toolId ? { ...t, done: true } : t)) },
          }
        })
      } else if (msg.type === 'subagentClear') {
        const id = msg.id as number
        const parentToolId = msg.parentToolId as string
        setSubagentTools((prev) => {
          const agentSubs = prev[id]
          if (!agentSubs || !(parentToolId in agentSubs)) return prev
          const next = { ...agentSubs }
          delete next[parentToolId]
          if (Object.keys(next).length === 0) {
            const outer = { ...prev }
            delete outer[id]
            return outer
          }
          return { ...prev, [id]: next }
        })
        // Trigger message travel animation before removing sub-agent
        const subId = os.getSubagentId(id, parentToolId)
        if (subId !== null) {
          os.triggerMessageTravel(subId)
        }
        // Remove sub-agent character
        os.removeSubagent(id, parentToolId)
        setSubagentCharacters((prev) => prev.filter((s) => !(s.parentAgentId === id && s.parentToolId === parentToolId)))
        os.showEmote(id, EmoteType.HIGH_FIVE, EMOTE_HIGH_FIVE_DURATION_SEC)
        fireAlertRef.current?.(AET.SUBAGENT_COMPLETED, id, getAgentName(os, id), 'Sub-agent completed task')
      } else if (msg.type === 'characterSpritesLoaded') {
        const characters = msg.characters as Array<{ down: string[][][]; up: string[][][]; right: string[][][] }>
        console.log(`[Webview] Received ${characters.length} pre-colored character sprites`)
        setCharacterTemplates(characters)
      } else if (msg.type === 'floorTilesLoaded') {
        const sprites = msg.sprites as string[][][]
        console.log(`[Webview] Received ${sprites.length} floor tile patterns`)
        setFloorSprites(sprites)
      } else if (msg.type === 'wallTilesLoaded') {
        const sprites = msg.sprites as string[][][]
        console.log(`[Webview] Received ${sprites.length} wall tile sprites`)
        setWallSprites(sprites)
      } else if (msg.type === 'settingsLoaded') {
        const soundOn = msg.soundEnabled as boolean
        setSoundEnabled(soundOn)
        if (msg.alertSettings) {
          onAlertSettingsLoadedRef.current?.(msg.alertSettings as AlertSettings)
        }
        if (msg.pinnedAgentIds) {
          onPinnedAgentIdsLoadedRef.current?.(msg.pinnedAgentIds as number[])
        }
        if (msg.ambianceSettings) {
          onAmbianceSettingsLoadedRef.current?.(msg.ambianceSettings as AmbianceSettings)
        }
        if (msg.minimapEnabled !== undefined) {
          onMinimapEnabledLoadedRef.current?.(msg.minimapEnabled as boolean)
        }
      } else if (msg.type === 'roomSystemLoaded') {
        setRoomState({
          rooms: msg.rooms as RoomInfo[],
          activeRoomId: msg.activeRoomId as string,
          agentRoomAssignments: (msg.agentRoomAssignments || {}) as Record<number, string>,
        })
      } else if (msg.type === 'furnitureAssetsLoaded') {
        try {
          const catalog = msg.catalog as FurnitureAsset[]
          const sprites = msg.sprites as Record<string, string[][]>
          console.log(`[Webview] Loaded ${catalog.length} furniture assets`)
          // Build dynamic catalog immediately so getCatalogEntry() works when layoutLoaded arrives next
          buildDynamicCatalog({ catalog, sprites })
          setLoadedAssets({ catalog, sprites })
        } catch (err) {
          console.error(`[Webview] Error processing furnitureAssetsLoaded:`, err)
        }
      }
    }
    window.addEventListener('message', handler)
    vscode.postMessage({ type: 'webviewReady' })
    return () => window.removeEventListener('message', handler)
  }, [getOfficeState])

  return { agents, selectedAgent, agentTools, agentStatuses, subagentTools, subagentCharacters, layoutReady, loadedAssets, labelTick, roomState }
}
