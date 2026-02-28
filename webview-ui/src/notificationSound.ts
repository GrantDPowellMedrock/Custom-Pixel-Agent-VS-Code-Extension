import {
  NOTIFICATION_NOTE_1_HZ,
  NOTIFICATION_NOTE_2_HZ,
  NOTIFICATION_NOTE_1_START_SEC,
  NOTIFICATION_NOTE_2_START_SEC,
  NOTIFICATION_NOTE_DURATION_SEC,
  NOTIFICATION_VOLUME,
  SOUND_CHIME_FREQ_1,
  SOUND_CHIME_FREQ_2,
  SOUND_CHIME_DELAY,
  SOUND_CHIME_DURATION,
  SOUND_CHIME_VOLUME,
  SOUND_DING_FREQ,
  SOUND_DING_DURATION,
  SOUND_DING_VOLUME,
  SOUND_ALERT_FREQ_1,
  SOUND_ALERT_FREQ_2,
  SOUND_ALERT_DELAY,
  SOUND_ALERT_DURATION,
  SOUND_ALERT_VOLUME,
  SOUND_CLICK_FREQ,
  SOUND_CLICK_DURATION,
  SOUND_CLICK_VOLUME,
} from './constants.js'

let soundEnabled = true
let audioCtx: AudioContext | null = null

export function setSoundEnabled(enabled: boolean): void {
  soundEnabled = enabled
}

export function isSoundEnabled(): boolean {
  return soundEnabled
}

function playNote(ctx: AudioContext, freq: number, startOffset: number, duration?: number, volume?: number): void {
  const dur = duration ?? NOTIFICATION_NOTE_DURATION_SEC
  const vol = volume ?? NOTIFICATION_VOLUME
  const t = ctx.currentTime + startOffset
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()

  osc.type = 'sine'
  osc.frequency.setValueAtTime(freq, t)

  gain.gain.setValueAtTime(vol, t)
  gain.gain.exponentialRampToValueAtTime(0.001, t + dur)

  osc.connect(gain)
  gain.connect(ctx.destination)

  osc.start(t)
  osc.stop(t + dur)
}

// ── Sound Presets ──────────────────────────────────────────
export interface SoundPresetConfig {
  label: string
  play: (ctx: AudioContext) => void
}

export const SOUND_PRESETS: Record<string, SoundPresetConfig> = {
  chime: {
    label: 'Chime',
    play: (ctx) => {
      playNote(ctx, SOUND_CHIME_FREQ_1, 0, SOUND_CHIME_DURATION, SOUND_CHIME_VOLUME)
      playNote(ctx, SOUND_CHIME_FREQ_2, SOUND_CHIME_DELAY, SOUND_CHIME_DURATION, SOUND_CHIME_VOLUME)
    },
  },
  ding: {
    label: 'Ding',
    play: (ctx) => {
      playNote(ctx, SOUND_DING_FREQ, 0, SOUND_DING_DURATION, SOUND_DING_VOLUME)
    },
  },
  alert: {
    label: 'Alert',
    play: (ctx) => {
      playNote(ctx, SOUND_ALERT_FREQ_1, 0, SOUND_ALERT_DURATION, SOUND_ALERT_VOLUME)
      playNote(ctx, SOUND_ALERT_FREQ_2, SOUND_ALERT_DELAY, SOUND_ALERT_DURATION, SOUND_ALERT_VOLUME)
    },
  },
  click: {
    label: 'Click',
    play: (ctx) => {
      playNote(ctx, SOUND_CLICK_FREQ, 0, SOUND_CLICK_DURATION, SOUND_CLICK_VOLUME)
    },
  },
} as const

/** Play a named sound preset. No-op if sound is disabled or preset not found. */
export async function playSoundPreset(name: string): Promise<void> {
  if (!soundEnabled) return
  const preset = SOUND_PRESETS[name]
  if (!preset) return
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext()
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume()
    }
    preset.play(audioCtx)
  } catch {
    // Audio may not be available
  }
}

export async function playDoneSound(): Promise<void> {
  if (!soundEnabled) return
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext()
    }
    // Resume suspended context (webviews suspend until user gesture)
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume()
    }
    // Ascending two-note chime: E5 -> E6
    playNote(audioCtx, NOTIFICATION_NOTE_1_HZ, NOTIFICATION_NOTE_1_START_SEC)
    playNote(audioCtx, NOTIFICATION_NOTE_2_HZ, NOTIFICATION_NOTE_2_START_SEC)
  } catch {
    // Audio may not be available
  }
}

/** Call from any user-gesture handler to ensure AudioContext is unlocked */
export function unlockAudio(): void {
  try {
    if (!audioCtx) {
      audioCtx = new AudioContext()
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume()
    }
  } catch {
    // ignore
  }
}
