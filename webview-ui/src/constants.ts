import type { FloorColor } from './office/types.js'

// ── Grid & Layout ────────────────────────────────────────────
export const TILE_SIZE = 16
export const DEFAULT_COLS = 20
export const DEFAULT_ROWS = 11
export const MAX_COLS = 64
export const MAX_ROWS = 64

// ── Character Animation ─────────────────────────────────────
export const WALK_SPEED_PX_PER_SEC = 48
export const WALK_FRAME_DURATION_SEC = 0.15
export const TYPE_FRAME_DURATION_SEC = 0.3
export const WANDER_PAUSE_MIN_SEC = 2.0
export const WANDER_PAUSE_MAX_SEC = 20.0
export const WANDER_MOVES_BEFORE_REST_MIN = 3
export const WANDER_MOVES_BEFORE_REST_MAX = 6
export const SEAT_REST_MIN_SEC = 120.0
export const SEAT_REST_MAX_SEC = 240.0

// ── Matrix Effect ────────────────────────────────────────────
export const MATRIX_EFFECT_DURATION_SEC = 0.3
export const MATRIX_TRAIL_LENGTH = 6
export const MATRIX_SPRITE_COLS = 16
export const MATRIX_SPRITE_ROWS = 24
export const MATRIX_FLICKER_FPS = 30
export const MATRIX_FLICKER_VISIBILITY_THRESHOLD = 180
export const MATRIX_COLUMN_STAGGER_RANGE = 0.3
export const MATRIX_HEAD_COLOR = '#ccffcc'
export const MATRIX_TRAIL_OVERLAY_ALPHA = 0.6
export const MATRIX_TRAIL_EMPTY_ALPHA = 0.5
export const MATRIX_TRAIL_MID_THRESHOLD = 0.33
export const MATRIX_TRAIL_DIM_THRESHOLD = 0.66

// ── Rendering ────────────────────────────────────────────────
export const CHARACTER_SITTING_OFFSET_PX = 6
export const CHARACTER_Z_SORT_OFFSET = 0.5
export const OUTLINE_Z_SORT_OFFSET = 0.001
export const SELECTED_OUTLINE_ALPHA = 1.0
export const HOVERED_OUTLINE_ALPHA = 0.5
export const GHOST_PREVIEW_SPRITE_ALPHA = 0.5
export const GHOST_PREVIEW_TINT_ALPHA = 0.25
export const SELECTION_DASH_PATTERN: [number, number] = [4, 3]
export const BUTTON_MIN_RADIUS = 6
export const BUTTON_RADIUS_ZOOM_FACTOR = 3
export const BUTTON_ICON_SIZE_FACTOR = 0.45
export const BUTTON_LINE_WIDTH_MIN = 1.5
export const BUTTON_LINE_WIDTH_ZOOM_FACTOR = 0.5
export const BUBBLE_FADE_DURATION_SEC = 0.5
export const BUBBLE_SITTING_OFFSET_PX = 10
export const BUBBLE_VERTICAL_OFFSET_PX = 24
export const FALLBACK_FLOOR_COLOR = '#808080'

// ── Rendering - Overlay Colors (canvas, not CSS) ─────────────
export const SEAT_OWN_COLOR = 'rgba(0, 127, 212, 0.35)'
export const SEAT_AVAILABLE_COLOR = 'rgba(0, 200, 80, 0.35)'
export const SEAT_BUSY_COLOR = 'rgba(220, 50, 50, 0.35)'
export const GRID_LINE_COLOR = 'rgba(255,255,255,0.12)'
export const VOID_TILE_OUTLINE_COLOR = 'rgba(255,255,255,0.08)'
export const VOID_TILE_DASH_PATTERN: [number, number] = [2, 2]
export const GHOST_BORDER_HOVER_FILL = 'rgba(60, 130, 220, 0.25)'
export const GHOST_BORDER_HOVER_STROKE = 'rgba(60, 130, 220, 0.5)'
export const GHOST_BORDER_STROKE = 'rgba(255, 255, 255, 0.06)'
export const GHOST_VALID_TINT = '#00ff00'
export const GHOST_INVALID_TINT = '#ff0000'
export const SELECTION_HIGHLIGHT_COLOR = '#007fd4'
export const DELETE_BUTTON_BG = 'rgba(200, 50, 50, 0.85)'
export const ROTATE_BUTTON_BG = 'rgba(50, 120, 200, 0.85)'

// ── Camera ───────────────────────────────────────────────────
export const CAMERA_FOLLOW_LERP = 0.1
export const CAMERA_FOLLOW_SNAP_THRESHOLD = 0.5

// ── Zoom ─────────────────────────────────────────────────────
export const ZOOM_MIN = 1
export const ZOOM_MAX = 10
export const ZOOM_DEFAULT_DPR_FACTOR = 2
export const ZOOM_LEVEL_FADE_DELAY_MS = 1500
export const ZOOM_LEVEL_HIDE_DELAY_MS = 2000
export const ZOOM_LEVEL_FADE_DURATION_SEC = 0.5
export const ZOOM_SCROLL_THRESHOLD = 50
export const PAN_MARGIN_FRACTION = 0.25

// ── Editor ───────────────────────────────────────────────────
export const UNDO_STACK_MAX_SIZE = 50
export const LAYOUT_SAVE_DEBOUNCE_MS = 500
export const DEFAULT_FLOOR_COLOR: FloorColor = { h: 35, s: 30, b: 15, c: 0 }
export const DEFAULT_WALL_COLOR: FloorColor = { h: 240, s: 25, b: 0, c: 0 }
export const DEFAULT_NEUTRAL_COLOR: FloorColor = { h: 0, s: 0, b: 0, c: 0 }

// ── Notification Sound ──────────────────────────────────────
export const NOTIFICATION_NOTE_1_HZ = 659.25   // E5
export const NOTIFICATION_NOTE_2_HZ = 1318.51  // E6 (octave up)
export const NOTIFICATION_NOTE_1_START_SEC = 0
export const NOTIFICATION_NOTE_2_START_SEC = 0.1
export const NOTIFICATION_NOTE_DURATION_SEC = 0.18
export const NOTIFICATION_VOLUME = 0.14

// ── Game Logic ───────────────────────────────────────────────
export const MAX_DELTA_TIME_SEC = 0.1
export const WAITING_BUBBLE_DURATION_SEC = 2.0
export const DISMISS_BUBBLE_FAST_FADE_SEC = 0.3
export const INACTIVE_SEAT_TIMER_MIN_SEC = 3.0
export const INACTIVE_SEAT_TIMER_RANGE_SEC = 2.0
export const PALETTE_COUNT = 6
export const HUE_SHIFT_MIN_DEG = 45
export const HUE_SHIFT_RANGE_DEG = 271
export const AUTO_ON_FACING_DEPTH = 3
export const AUTO_ON_SIDE_DEPTH = 2
export const CHARACTER_HIT_HALF_WIDTH = 8
export const CHARACTER_HIT_HEIGHT = 24
export const TOOL_OVERLAY_VERTICAL_OFFSET = 32
export const PULSE_ANIMATION_DURATION_SEC = 1.5

// ── Alert / Toast System ───────────────────────────────────
export const TOAST_MAX_VISIBLE = 4
export const TOAST_WIDTH_PX = 280
export const TOAST_HEIGHT_PX = 60
export const TOAST_GAP_PX = 6
export const TOAST_MARGIN_RIGHT_PX = 12
export const TOAST_MARGIN_BOTTOM_PX = 60
export const TOAST_SLIDE_IN_MS = 200
export const TOAST_FADE_OUT_MS = 300
export const TOAST_DEFAULT_DURATION_SEC = 5
export const TOAST_MIN_DURATION_SEC = 1
export const TOAST_MAX_DURATION_SEC = 60

export const ALERT_HISTORY_MAX_ENTRIES = 100

// ── Sound Preset Parameters ────────────────────────────────
/** Chime: ascending E5 -> E6 (current default) */
export const SOUND_CHIME_FREQ_1 = 659.25
export const SOUND_CHIME_FREQ_2 = 1318.51
export const SOUND_CHIME_DELAY = 0.1
export const SOUND_CHIME_DURATION = 0.18
export const SOUND_CHIME_VOLUME = 0.14

/** Ding: single C6 bell */
export const SOUND_DING_FREQ = 1046.5
export const SOUND_DING_DURATION = 0.25
export const SOUND_DING_VOLUME = 0.12

/** Alert: descending E6 -> E5 (reverse chime for errors/warnings) */
export const SOUND_ALERT_FREQ_1 = 1318.51
export const SOUND_ALERT_FREQ_2 = 659.25
export const SOUND_ALERT_DELAY = 0.1
export const SOUND_ALERT_DURATION = 0.18
export const SOUND_ALERT_VOLUME = 0.14

/** Click: short percussive tick */
export const SOUND_CLICK_FREQ = 800
export const SOUND_CLICK_DURATION = 0.05
export const SOUND_CLICK_VOLUME = 0.10

// ── Alert Defaults ─────────────────────────────────────────
export const ALERT_DEFAULT_DURATION_SEC = 5
export const ALERT_IDLE_THRESHOLD_SEC = 30

// ── Activity Timeline ─────────────────────────────────────
export const TIMELINE_BUFFER_SIZE = 500
export const TIMELINE_UPDATE_INTERVAL_MS = 1000

/** Time scale options for the timeline view (in seconds) */
export const TIMELINE_SCALE_5MIN_SEC = 5 * 60
export const TIMELINE_SCALE_15MIN_SEC = 15 * 60
export const TIMELINE_SCALE_1HR_SEC = 60 * 60
/** 0 means show all events */
export const TIMELINE_SCALE_ALL = 0

export const TIMELINE_ROW_HEIGHT_PX = 32
export const TIMELINE_LABEL_WIDTH_PX = 120
export const TIMELINE_TICK_HEIGHT_PX = 8
export const TIMELINE_TOOLTIP_OFFSET_PX = 8
export const TIMELINE_MIN_SEGMENT_WIDTH_PX = 2

// ── Agent Statistics ──────────────────────────────────────
export const STATS_BAR_MAX_WIDTH_PX = 200
export const STATS_BAR_HEIGHT_PX = 16
export const STATS_CARD_GAP_PX = 12
export const STATS_GRID_COLUMNS = 2

// ── Minimap ─────────────────────────────────────────────────
export const MINIMAP_MAX_WIDTH = 160
export const MINIMAP_MAX_HEIGHT = 100
export const MINIMAP_MARGIN_PX = 8
export const MINIMAP_OPACITY = 0.75
export const MINIMAP_UPDATE_INTERVAL_MS = 100  // 10fps
export const MINIMAP_AGENT_DOT_RADIUS = 3
export const MINIMAP_VIEWPORT_STROKE_WIDTH = 1
export const MINIMAP_BOTTOM_PX = 50
export const MINIMAP_RIGHT_PX = 10
export const MINIMAP_PULSE_INTERVAL_MS = 500

// ── Office Ambiance ────────────────────────────────────────
export const RAIN_PARTICLE_COUNT = 60
export const SNOW_PARTICLE_COUNT = 40
export const RAIN_SPEED = 200
export const SNOW_SPEED = 30

// ── Inter-Agent Connections ─────────────────────────────────
export const CONNECTION_LINE_DASH = 4
export const CONNECTION_LINE_GAP = 4
export const CONNECTION_LINE_OPACITY = 0.35
export const CONNECTION_LINE_WIDTH = 1
export const CONNECTION_DASH_SPEED = 30  // px/s for marching ants
export const CONNECTION_MESSAGE_TRAVEL_MS = 500
export const CONNECTION_MESSAGE_SIZE = 3  // sprite pixels

// ── Emotes ─────────────────────────────────────────────────
export const EMOTE_FRAME_DURATION_SEC = 0.2
export const EMOTE_VERTICAL_OFFSET_PX = 14
export const EMOTE_CELEBRATION_DURATION_SEC = 2.0
export const EMOTE_CONFUSION_DURATION_SEC = 0
export const EMOTE_FRUSTRATION_DURATION_SEC = 3.0
export const EMOTE_LIGHTBULB_DURATION_SEC = 1.5
export const EMOTE_COFFEE_DURATION_SEC = 0
export const EMOTE_TYPING_FURY_DURATION_SEC = 0
export const EMOTE_READING_DURATION_SEC = 0
export const EMOTE_SLEEP_DURATION_SEC = 0
export const EMOTE_WAVE_DURATION_SEC = 2.0
export const EMOTE_HIGH_FIVE_DURATION_SEC = 2.0
export const EMOTE_IDLE_SLEEP_THRESHOLD_SEC = 60
export const EMOTE_TOOL_TYPING_FURY_THRESHOLD_SEC = 10
export const EMOTE_TOOL_READING_THRESHOLD_SEC = 5
