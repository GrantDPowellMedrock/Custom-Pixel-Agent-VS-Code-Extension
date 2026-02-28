export {
  TILE_SIZE,
  DEFAULT_COLS,
  DEFAULT_ROWS,
  MAX_COLS,
  MAX_ROWS,
  MATRIX_EFFECT_DURATION_SEC as MATRIX_EFFECT_DURATION,
} from '../constants.js'

// ── Alert Event Types ──────────────────────────────────────
export const AlertEventType = {
  PERMISSION_NEEDED: 'permissionNeeded',
  TURN_COMPLETE: 'turnComplete',
  AGENT_ERROR: 'agentError',
  SUBAGENT_SPAWNED: 'subagentSpawned',
  SUBAGENT_COMPLETED: 'subagentCompleted',
  AGENT_CREATED: 'agentCreated',
  AGENT_REMOVED: 'agentRemoved',
} as const
export type AlertEventType = (typeof AlertEventType)[keyof typeof AlertEventType]

export const ALERT_EVENT_LABELS: Record<AlertEventType, string> = {
  [AlertEventType.PERMISSION_NEEDED]: 'Permission Needed',
  [AlertEventType.TURN_COMPLETE]: 'Turn Complete',
  [AlertEventType.AGENT_ERROR]: 'Agent Error',
  [AlertEventType.SUBAGENT_SPAWNED]: 'Sub-agent Spawned',
  [AlertEventType.SUBAGENT_COMPLETED]: 'Sub-agent Completed',
  [AlertEventType.AGENT_CREATED]: 'Agent Created',
  [AlertEventType.AGENT_REMOVED]: 'Agent Removed',
}

export const ALERT_EVENT_ICONS: Record<AlertEventType, string> = {
  [AlertEventType.PERMISSION_NEEDED]: '?',
  [AlertEventType.TURN_COMPLETE]: 'v',
  [AlertEventType.AGENT_ERROR]: '!',
  [AlertEventType.SUBAGENT_SPAWNED]: '+',
  [AlertEventType.SUBAGENT_COMPLETED]: '-',
  [AlertEventType.AGENT_CREATED]: '*',
  [AlertEventType.AGENT_REMOVED]: 'x',
}

export const ALERT_EVENT_COLORS: Record<AlertEventType, string> = {
  [AlertEventType.PERMISSION_NEEDED]: '#cca700',
  [AlertEventType.TURN_COMPLETE]: '#5ac88c',
  [AlertEventType.AGENT_ERROR]: '#f38ba8',
  [AlertEventType.SUBAGENT_SPAWNED]: '#89b4fa',
  [AlertEventType.SUBAGENT_COMPLETED]: '#89b4fa',
  [AlertEventType.AGENT_CREATED]: '#999',
  [AlertEventType.AGENT_REMOVED]: '#999',
}

export interface AlertEventConfig {
  enabled: boolean
  bubble: boolean
  toast: boolean
  sound: boolean
  soundPreset: string
  durationSec: number
  autoDismiss: boolean
}

export interface AlertSettings {
  events: Record<AlertEventType, AlertEventConfig>
}

export interface ToastNotification {
  id: string
  eventType: AlertEventType
  agentId: number
  agentName: string
  message: string
  timestamp: number
  durationSec: number
  autoDismiss: boolean
}

export interface AlertHistoryEntry {
  id: string
  eventType: AlertEventType
  agentId: number
  agentName: string
  message: string
  timestamp: number
}

export const DEFAULT_ALERT_SETTINGS: AlertSettings = {
  events: {
    [AlertEventType.PERMISSION_NEEDED]: {
      enabled: true,
      bubble: true,
      toast: true,
      sound: true,
      soundPreset: 'alert',
      durationSec: 0,
      autoDismiss: false,
    },
    [AlertEventType.TURN_COMPLETE]: {
      enabled: true,
      bubble: true,
      toast: false,
      sound: true,
      soundPreset: 'chime',
      durationSec: 5,
      autoDismiss: true,
    },
    [AlertEventType.AGENT_ERROR]: {
      enabled: true,
      bubble: false,
      toast: true,
      sound: true,
      soundPreset: 'alert',
      durationSec: 8,
      autoDismiss: true,
    },
    [AlertEventType.SUBAGENT_SPAWNED]: {
      enabled: true,
      bubble: false,
      toast: true,
      sound: false,
      soundPreset: 'click',
      durationSec: 4,
      autoDismiss: true,
    },
    [AlertEventType.SUBAGENT_COMPLETED]: {
      enabled: true,
      bubble: false,
      toast: true,
      sound: false,
      soundPreset: 'ding',
      durationSec: 4,
      autoDismiss: true,
    },
    [AlertEventType.AGENT_CREATED]: {
      enabled: true,
      bubble: false,
      toast: true,
      sound: false,
      soundPreset: 'click',
      durationSec: 4,
      autoDismiss: true,
    },
    [AlertEventType.AGENT_REMOVED]: {
      enabled: true,
      bubble: false,
      toast: true,
      sound: false,
      soundPreset: 'click',
      durationSec: 4,
      autoDismiss: true,
    },
  },
}

export const TileType = {
  WALL: 0,
  FLOOR_1: 1,
  FLOOR_2: 2,
  FLOOR_3: 3,
  FLOOR_4: 4,
  FLOOR_5: 5,
  FLOOR_6: 6,
  FLOOR_7: 7,
  VOID: 8,
} as const
export type TileType = (typeof TileType)[keyof typeof TileType]

/** Per-tile color settings for floor pattern colorization */
export interface FloorColor {
  /** Hue: 0-360 in colorize mode, -180 to +180 in adjust mode */
  h: number
  /** Saturation: 0-100 in colorize mode, -100 to +100 in adjust mode */
  s: number
  /** Brightness -100 to 100 */
  b: number
  /** Contrast -100 to 100 */
  c: number
  /** When true, use Photoshop-style Colorize (grayscale → fixed HSL). Default: adjust mode. */
  colorize?: boolean
}

export const CharacterState = {
  IDLE: 'idle',
  WALK: 'walk',
  TYPE: 'type',
} as const
export type CharacterState = (typeof CharacterState)[keyof typeof CharacterState]

export const EmoteType = {
  CELEBRATION: 'celebration',
  CONFUSION: 'confusion',
  FRUSTRATION: 'frustration',
  LIGHTBULB: 'lightbulb',
  COFFEE: 'coffee',
  TYPING_FURY: 'typingFury',
  READING: 'reading',
  SLEEP: 'sleep',
  WAVE: 'wave',
  HIGH_FIVE: 'highFive',
} as const
export type EmoteType = (typeof EmoteType)[keyof typeof EmoteType]

export interface EmoteState {
  /** Which emote is showing */
  type: EmoteType
  /** Countdown to auto-dismiss in seconds (0 = persistent until cleared) */
  timer: number
  /** Current animation frame index */
  frame: number
  /** Time accumulator for frame cycling (seconds) */
  frameTimer: number
}

export const Direction = {
  DOWN: 0,
  LEFT: 1,
  RIGHT: 2,
  UP: 3,
} as const
export type Direction = (typeof Direction)[keyof typeof Direction]

/** 2D array of hex color strings (or '' for transparent). [row][col] */
export type SpriteData = string[][]

export interface Seat {
  /** Chair furniture uid */
  uid: string
  /** Tile col where agent sits */
  seatCol: number
  /** Tile row where agent sits */
  seatRow: number
  /** Direction character faces when sitting (toward adjacent desk) */
  facingDir: Direction
  assigned: boolean
}

export interface FurnitureInstance {
  sprite: SpriteData
  /** Pixel x (top-left) */
  x: number
  /** Pixel y (top-left) */
  y: number
  /** Y value used for depth sorting (typically bottom edge) */
  zY: number
}

export interface ToolActivity {
  toolId: string
  status: string
  done: boolean
  permissionWait?: boolean
}

export const FurnitureType = {
  // Original hand-drawn sprites (kept for backward compat)
  DESK: 'desk',
  BOOKSHELF: 'bookshelf',
  PLANT: 'plant',
  COOLER: 'cooler',
  WHITEBOARD: 'whiteboard',
  CHAIR: 'chair',
  PC: 'pc',
  LAMP: 'lamp',
} as const
export type FurnitureType = (typeof FurnitureType)[keyof typeof FurnitureType]

export const EditTool = {
  TILE_PAINT: 'tile_paint',
  WALL_PAINT: 'wall_paint',
  FURNITURE_PLACE: 'furniture_place',
  FURNITURE_PICK: 'furniture_pick',
  SELECT: 'select',
  EYEDROPPER: 'eyedropper',
  ERASE: 'erase',
} as const
export type EditTool = (typeof EditTool)[keyof typeof EditTool]

export interface FurnitureCatalogEntry {
  type: string // FurnitureType enum or asset ID
  label: string
  footprintW: number
  footprintH: number
  sprite: SpriteData
  isDesk: boolean
  category?: string
  /** Orientation from rotation group: 'front' | 'back' | 'left' | 'right' */
  orientation?: string
  /** Whether this item can be placed on top of desk/table surfaces */
  canPlaceOnSurfaces?: boolean
  /** Number of tile rows from the top of the footprint that are "background" (allow placement, still block walking). Default 0. */
  backgroundTiles?: number
  /** Whether this item can be placed on wall tiles */
  canPlaceOnWalls?: boolean
}

export interface PlacedFurniture {
  uid: string
  type: string // FurnitureType enum or asset ID
  col: number
  row: number
  /** Optional color override for furniture */
  color?: FloorColor
}

export interface OfficeLayout {
  version: 1
  cols: number
  rows: number
  tiles: TileType[]
  furniture: PlacedFurniture[]
  /** Per-tile color settings, parallel to tiles array. null = wall/no color */
  tileColors?: Array<FloorColor | null>
}

// ── Ambiance Types ────────────────────────────────────────
export type WeatherType = 'none' | 'rain' | 'snow' | 'sunshine'

export interface AmbianceSettings {
  dayNightEnabled: boolean
  weatherType: WeatherType
}

// ── Timeline & Statistics Types ────────────────────────────

export const TimelineEventType = {
  TOOL_START: 'tool-start',
  TOOL_DONE: 'tool-done',
  STATUS_CHANGE: 'status-change',
  PERMISSION_START: 'permission-start',
  PERMISSION_CLEAR: 'permission-clear',
  TURN_COMPLETE: 'turn-complete',
  SUB_AGENT_SPAWN: 'sub-agent-spawn',
  SUB_AGENT_COMPLETE: 'sub-agent-complete',
} as const
export type TimelineEventType = (typeof TimelineEventType)[keyof typeof TimelineEventType]

export interface TimelineEvent {
  type: TimelineEventType
  agentId: number
  timestamp: number
  toolName?: string
  duration?: number
  details?: string
}

export interface AgentStats {
  totalActiveTime: number
  totalIdleTime: number
  turnCount: number
  avgTurnDuration: number
  toolUseCounts: Record<string, number>
  permissionWaitCount: number
  totalPermissionWaitTime: number
  subagentSpawnCount: number
  longestToolRun: { toolName: string; duration: number } | null
  sessionStart: number
}

export interface Character {
  id: number
  state: CharacterState
  dir: Direction
  /** Pixel position */
  x: number
  y: number
  /** Current tile column */
  tileCol: number
  /** Current tile row */
  tileRow: number
  /** Remaining path steps (tile coords) */
  path: Array<{ col: number; row: number }>
  /** 0-1 lerp between current tile and next tile */
  moveProgress: number
  /** Current tool name for typing vs reading animation, or null */
  currentTool: string | null
  /** Palette index (0-5) */
  palette: number
  /** Hue shift in degrees (0 = no shift, ≥45 for repeated palettes) */
  hueShift: number
  /** Animation frame index */
  frame: number
  /** Time accumulator for animation */
  frameTimer: number
  /** Timer for idle wander decisions */
  wanderTimer: number
  /** Number of wander moves completed in current roaming cycle */
  wanderCount: number
  /** Max wander moves before returning to seat for rest */
  wanderLimit: number
  /** Whether the agent is actively working */
  isActive: boolean
  /** Assigned seat uid, or null if no seat */
  seatId: string | null
  /** Active speech bubble type, or null if none showing */
  bubbleType: 'permission' | 'waiting' | null
  /** Countdown timer for bubble (waiting: 2→0, permission: unused) */
  bubbleTimer: number
  /** Timer to stay seated while inactive after seat reassignment (counts down to 0) */
  seatTimer: number
  /** Whether this character represents a sub-agent (spawned by Task tool) */
  isSubagent: boolean
  /** Parent agent ID if this is a sub-agent, null otherwise */
  parentAgentId: number | null
  /** Active matrix spawn/despawn effect, or null */
  matrixEffect: 'spawn' | 'despawn' | null
  /** Timer counting up from 0 to MATRIX_EFFECT_DURATION */
  matrixEffectTimer: number
  /** Per-column random seeds (16 values) for staggered rain timing */
  matrixEffectSeeds: number[]
  /** Display name label shown above the character */
  label: string | null
  /** Source environment: VS Code extension, Terminal/CLI, or WSL */
  source: 'VS' | 'T' | 'WSL' | null
  /** Timestamp when agent became idle, or null if active */
  idleSince: number | null
  /** Active emote animation, or null if none showing */
  emote: EmoteState | null
  /** Accumulated time (seconds) the current tool has been active */
  toolActiveTimer: number
}
