import type { SpriteData } from '../types.js'

const _ = '' // transparent

// ── Celebration — yellow star/sparkle burst (3 frames, 10×10) ──────

const CELEBRATION_FRAME_0: SpriteData = (() => {
  const Y = '#FFD700' // gold
  const W = '#FFFFFF' // white sparkle
  return [
    [_, _, _, _, W, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, Y, _, _, _, _, _],
    [_, _, Y, Y, Y, Y, Y, _, _, _],
    [W, _, _, Y, Y, Y, _, _, W, _],
    [_, _, Y, Y, Y, Y, Y, _, _, _],
    [_, _, _, _, Y, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, W, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

const CELEBRATION_FRAME_1: SpriteData = (() => {
  const Y = '#FFD700'
  const W = '#FFFFFF'
  const L = '#FFF68F' // light yellow
  return [
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, W, _, W, _, _, _, _],
    [_, _, _, _, L, _, _, _, _, _],
    [_, _, _, L, Y, L, _, _, _, _],
    [_, W, _, _, Y, _, _, W, _, _],
    [_, _, _, L, Y, L, _, _, _, _],
    [_, _, _, _, L, _, _, _, _, _],
    [_, _, _, W, _, W, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

const CELEBRATION_FRAME_2: SpriteData = (() => {
  const Y = '#FFD700'
  const W = '#FFFFFF'
  const L = '#FFF68F'
  return [
    [_, _, _, _, _, _, _, _, _, _],
    [_, W, _, _, _, _, _, W, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, Y, _, _, _, _, _],
    [_, _, _, Y, L, Y, _, _, _, _],
    [_, _, _, _, Y, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, W, _, _, _, _, _, W, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_CELEBRATION_FRAMES: SpriteData[] = [
  CELEBRATION_FRAME_0,
  CELEBRATION_FRAME_1,
  CELEBRATION_FRAME_2,
]

// ── Confusion — spinning question mark, amber (3 frames, 8×8) ─────

const CONFUSION_FRAME_0: SpriteData = (() => {
  const A = '#CCA700' // amber
  const D = '#997700' // dark amber
  return [
    [_, _, A, A, A, A, _, _],
    [_, A, D, _, _, D, A, _],
    [_, _, _, _, _, D, A, _],
    [_, _, _, _, A, D, _, _],
    [_, _, _, A, D, _, _, _],
    [_, _, _, A, D, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, A, D, _, _, _],
  ]
})()

const CONFUSION_FRAME_1: SpriteData = (() => {
  const A = '#CCA700'
  const D = '#997700'
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, A, A, A, A, _, _],
    [_, A, D, _, _, D, A, _],
    [_, _, _, _, A, D, _, _],
    [_, _, _, A, D, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, A, D, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const CONFUSION_FRAME_2: SpriteData = (() => {
  const A = '#CCA700'
  const D = '#997700'
  const W = '#FFFFFF'
  return [
    [_, _, A, A, A, A, _, _],
    [_, A, D, _, _, D, A, _],
    [_, _, _, _, _, D, A, _],
    [_, _, _, _, A, D, _, _],
    [_, _, _, A, D, _, _, _],
    [_, _, _, A, D, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, W, A, D, W, _, _],
  ]
})()

export const EMOTE_CONFUSION_FRAMES: SpriteData[] = [
  CONFUSION_FRAME_0,
  CONFUSION_FRAME_1,
  CONFUSION_FRAME_2,
]

// ── Frustration — red anger cloud / sweat drop (2 frames, 8×8) ────

const FRUSTRATION_FRAME_0: SpriteData = (() => {
  const R = '#CC4444' // red
  const D = '#992222' // dark red
  return [
    [_, _, _, _, _, _, _, _],
    [_, R, _, _, _, _, R, _],
    [_, _, D, _, _, D, _, _],
    [_, _, _, R, R, _, _, _],
    [_, _, D, _, _, D, _, _],
    [_, R, _, _, _, _, R, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const FRUSTRATION_FRAME_1: SpriteData = (() => {
  const R = '#CC4444'
  const D = '#992222'
  const B = '#5588CC' // blue sweat
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, R, _, _, R, _, _],
    [_, R, _, D, D, _, R, _],
    [_, _, D, R, R, D, _, _],
    [_, R, _, D, D, _, R, _],
    [_, _, R, _, _, R, _, _],
    [_, _, _, _, _, _, B, _],
    [_, _, _, _, _, _, B, _],
  ]
})()

export const EMOTE_FRUSTRATION_FRAMES: SpriteData[] = [
  FRUSTRATION_FRAME_0,
  FRUSTRATION_FRAME_1,
]

// ── Lightbulb — yellow light bulb glow (2 frames, 8×8) ────────────

const LIGHTBULB_FRAME_0: SpriteData = (() => {
  const Y = '#FFD700' // yellow
  const W = '#FFFFFF' // white glow
  const G = '#888888' // gray base
  return [
    [_, _, _, W, W, _, _, _],
    [_, _, W, Y, Y, W, _, _],
    [_, W, Y, Y, Y, Y, W, _],
    [_, W, Y, Y, Y, Y, W, _],
    [_, _, W, Y, Y, W, _, _],
    [_, _, _, G, G, _, _, _],
    [_, _, _, G, G, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const LIGHTBULB_FRAME_1: SpriteData = (() => {
  const Y = '#FFD700'
  const W = '#FFFFFF'
  const L = '#FFF68F' // bright glow
  const G = '#888888'
  return [
    [_, _, L, W, W, L, _, _],
    [_, L, W, Y, Y, W, L, _],
    [L, W, Y, W, W, Y, W, L],
    [_, W, Y, Y, Y, Y, W, _],
    [_, _, W, Y, Y, W, _, _],
    [_, _, _, G, G, _, _, _],
    [_, _, _, G, G, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_LIGHTBULB_FRAMES: SpriteData[] = [
  LIGHTBULB_FRAME_0,
  LIGHTBULB_FRAME_1,
]

// ── Coffee — coffee cup with rising steam (3 frames, 8×8) ─────────

const COFFEE_FRAME_0: SpriteData = (() => {
  const C = '#8B6914' // cup brown
  const D = '#6B4E0A' // dark brown
  const S = '#CCCCCC' // steam
  const L = '#A07828' // liquid
  return [
    [_, _, _, S, _, _, _, _],
    [_, _, S, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, C, D, D, D, D, C, _],
    [_, C, L, L, L, L, C, _],
    [_, C, L, L, L, L, C, _],
    [_, _, C, C, C, C, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const COFFEE_FRAME_1: SpriteData = (() => {
  const C = '#8B6914'
  const D = '#6B4E0A'
  const S = '#CCCCCC'
  const L = '#A07828'
  return [
    [_, _, S, _, _, _, _, _],
    [_, _, _, S, _, _, _, _],
    [_, _, S, _, _, _, _, _],
    [_, C, D, D, D, D, C, _],
    [_, C, L, L, L, L, C, _],
    [_, C, L, L, L, L, C, _],
    [_, _, C, C, C, C, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const COFFEE_FRAME_2: SpriteData = (() => {
  const C = '#8B6914'
  const D = '#6B4E0A'
  const S = '#CCCCCC'
  const L = '#A07828'
  return [
    [_, _, _, _, S, _, _, _],
    [_, _, _, S, _, _, _, _],
    [_, _, _, _, S, _, _, _],
    [_, C, D, D, D, D, C, _],
    [_, C, L, L, L, L, C, _],
    [_, C, L, L, L, L, C, _],
    [_, _, C, C, C, C, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_COFFEE_FRAMES: SpriteData[] = [
  COFFEE_FRAME_0,
  COFFEE_FRAME_1,
  COFFEE_FRAME_2,
]

// ── Typing Fury — speed lines / sparks (3 frames, 10×10) ──────────

const TYPING_FURY_FRAME_0: SpriteData = (() => {
  const O = '#FF8844' // orange spark
  const Y = '#FFD700' // yellow
  return [
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [O, _, _, _, _, _, _, _, _, Y],
    [_, O, _, _, _, _, _, _, Y, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, O, _, _, _, _, _, _, Y, _],
    [O, _, _, _, _, _, _, _, _, Y],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

const TYPING_FURY_FRAME_1: SpriteData = (() => {
  const O = '#FF8844'
  const Y = '#FFD700'
  const W = '#FFFFFF'
  return [
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [O, O, _, _, _, _, _, _, Y, Y],
    [_, _, _, _, W, W, _, _, _, _],
    [_, _, _, _, W, W, _, _, _, _],
    [O, O, _, _, _, _, _, _, Y, Y],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

const TYPING_FURY_FRAME_2: SpriteData = (() => {
  const O = '#FF8844'
  const Y = '#FFD700'
  return [
    [_, _, _, _, _, _, _, _, _, _],
    [O, _, _, _, _, _, _, _, _, Y],
    [_, _, _, _, _, _, _, _, _, _],
    [_, O, _, _, _, _, _, _, Y, _],
    [_, _, O, _, _, _, _, Y, _, _],
    [_, _, O, _, _, _, _, Y, _, _],
    [_, O, _, _, _, _, _, _, Y, _],
    [_, _, _, _, _, _, _, _, _, _],
    [O, _, _, _, _, _, _, _, _, Y],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_TYPING_FURY_FRAMES: SpriteData[] = [
  TYPING_FURY_FRAME_0,
  TYPING_FURY_FRAME_1,
  TYPING_FURY_FRAME_2,
]

// ── Reading — small floating open book (2 frames, 8×8) ─────────────

const READING_FRAME_0: SpriteData = (() => {
  const B = '#5588CC' // blue cover
  const W = '#EEEEFF' // white page
  const L = '#AAAACC' // text lines
  const S = '#334466' // spine
  return [
    [_, _, _, _, _, _, _, _],
    [_, B, B, S, S, B, B, _],
    [_, B, W, S, W, W, B, _],
    [_, B, L, S, L, W, B, _],
    [_, B, W, S, W, L, B, _],
    [_, B, L, S, L, W, B, _],
    [_, B, B, S, S, B, B, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const READING_FRAME_1: SpriteData = (() => {
  const B = '#5588CC'
  const W = '#EEEEFF'
  const L = '#AAAACC'
  const S = '#334466'
  return [
    [_, _, _, _, _, _, _, _],
    [_, B, B, S, S, B, B, _],
    [_, B, W, S, W, L, B, _],
    [_, B, L, S, W, W, B, _],
    [_, B, W, S, L, W, B, _],
    [_, B, W, S, W, L, B, _],
    [_, B, B, S, S, B, B, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_READING_FRAMES: SpriteData[] = [
  READING_FRAME_0,
  READING_FRAME_1,
]

// ── Sleep — Zzz floating up (3 frames, 8×8) ───────────────────────

const SLEEP_FRAME_0: SpriteData = (() => {
  const Z = '#AAAACC' // light purple-gray
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, Z, Z, Z, _, _],
    [_, _, _, _, _, Z, _, _],
    // Note: 8 rows only
  ]
})()

const SLEEP_FRAME_1: SpriteData = (() => {
  const Z = '#AAAACC'
  const L = '#8888AA' // dimmer z
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, L, L, _, _],
    [_, _, _, _, _, L, _, _],
    [_, _, _, _, L, _, _, _],
    [_, _, _, _, L, L, _, _],
    [_, _, Z, Z, Z, _, _, _],
  ]
})()

const SLEEP_FRAME_2: SpriteData = (() => {
  const Z = '#AAAACC'
  const L = '#8888AA'
  const D = '#666688' // dimmest z
  return [
    [_, _, _, _, _, D, _, _],
    [_, _, _, _, _, D, _, _],
    [_, _, _, _, D, _, _, _],
    [_, _, _, _, D, D, _, _],
    [_, _, _, L, L, _, _, _],
    [_, _, _, _, L, _, _, _],
    [_, _, _, L, _, _, _, _],
    [_, _, Z, Z, Z, _, _, _],
  ]
})()

export const EMOTE_SLEEP_FRAMES: SpriteData[] = [
  SLEEP_FRAME_0,
  SLEEP_FRAME_1,
  SLEEP_FRAME_2,
]

// ── Wave — hand waving (3 frames, 8×8) ────────────────────────────

const WAVE_FRAME_0: SpriteData = (() => {
  const S = '#FFCC99' // skin
  const D = '#DEB887' // skin shadow
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, _, _, S, S, _, _],
    [_, _, _, S, D, S, _, _],
    [_, _, _, S, S, _, _, _],
    [_, _, _, S, _, _, _, _],
    [_, _, S, S, _, _, _, _],
    [_, _, S, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const WAVE_FRAME_1: SpriteData = (() => {
  const S = '#FFCC99'
  const D = '#DEB887'
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, _, S, S, _, _, _],
    [_, _, _, S, D, _, _, _],
    [_, _, _, _, S, _, _, _],
    [_, _, _, _, S, _, _, _],
    [_, _, _, S, S, _, _, _],
    [_, _, _, S, _, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

const WAVE_FRAME_2: SpriteData = (() => {
  const S = '#FFCC99'
  const D = '#DEB887'
  return [
    [_, _, _, _, _, _, _, _],
    [_, _, S, S, _, _, _, _],
    [_, _, S, D, S, _, _, _],
    [_, _, _, S, S, _, _, _],
    [_, _, _, S, _, _, _, _],
    [_, _, S, S, _, _, _, _],
    [_, _, S, _, _, _, _, _],
    [_, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_WAVE_FRAMES: SpriteData[] = [
  WAVE_FRAME_0,
  WAVE_FRAME_1,
  WAVE_FRAME_2,
]

// ── High Five — two hands clapping (2 frames, 10×10) ──────────────

const HIGH_FIVE_FRAME_0: SpriteData = (() => {
  const S = '#FFCC99' // skin
  const D = '#DEB887' // shadow
  return [
    [_, _, _, _, _, _, _, _, _, _],
    [_, S, S, _, _, _, _, S, S, _],
    [_, S, D, S, _, _, S, D, S, _],
    [_, _, S, S, _, _, S, S, _, _],
    [_, _, _, S, _, _, S, _, _, _],
    [_, _, _, S, _, _, S, _, _, _],
    [_, _, _, _, S, S, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

const HIGH_FIVE_FRAME_1: SpriteData = (() => {
  const S = '#FFCC99'
  const D = '#DEB887'
  const W = '#FFFFFF' // impact flash
  const Y = '#FFD700' // impact spark
  return [
    [_, _, _, _, Y, Y, _, _, _, _],
    [_, _, S, S, _, _, S, S, _, _],
    [_, _, S, D, W, W, D, S, _, _],
    [_, _, _, S, W, W, S, _, _, _],
    [_, _, _, S, S, S, S, _, _, _],
    [_, _, _, _, S, S, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
    [_, _, _, _, _, _, _, _, _, _],
  ]
})()

export const EMOTE_HIGH_FIVE_FRAMES: SpriteData[] = [
  HIGH_FIVE_FRAME_0,
  HIGH_FIVE_FRAME_1,
]

// ── Emote lookup map ───────────────────────────────────────────────

export const EMOTE_SPRITE_FRAMES: Record<string, SpriteData[]> = {
  celebration: EMOTE_CELEBRATION_FRAMES,
  confusion: EMOTE_CONFUSION_FRAMES,
  frustration: EMOTE_FRUSTRATION_FRAMES,
  lightbulb: EMOTE_LIGHTBULB_FRAMES,
  coffee: EMOTE_COFFEE_FRAMES,
  typingFury: EMOTE_TYPING_FURY_FRAMES,
  reading: EMOTE_READING_FRAMES,
  sleep: EMOTE_SLEEP_FRAMES,
  wave: EMOTE_WAVE_FRAMES,
  highFive: EMOTE_HIGH_FIVE_FRAMES,
}
