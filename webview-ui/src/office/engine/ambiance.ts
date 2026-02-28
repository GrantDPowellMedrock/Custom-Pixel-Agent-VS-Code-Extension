import type { WeatherType } from '../types.js'
import {
  RAIN_PARTICLE_COUNT,
  SNOW_PARTICLE_COUNT,
  RAIN_SPEED,
  SNOW_SPEED,
} from '../../constants.js'

export interface DayNightTint {
  r: number
  g: number
  b: number
  a: number
}

export interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  opacity: number
}

/** Get day/night tint based on current hour (0-23, fractional for smooth transitions) */
export function getDayNightTint(hour: number): DayNightTint {
  // Normalize hour to 0-24
  const h = ((hour % 24) + 24) % 24

  // Define periods with smooth interpolation
  if (h >= 6 && h < 10) {
    // Morning: warm orange fading to clear
    const t = (h - 6) / 4 // 0 at 6am, 1 at 10am
    return { r: 255, g: 180, b: 100, a: 0.05 * (1 - t) }
  } else if (h >= 10 && h < 16) {
    // Day: no tint
    return { r: 0, g: 0, b: 0, a: 0 }
  } else if (h >= 16 && h < 19) {
    // Evening: warm amber increasing
    const t = (h - 16) / 3 // 0 at 4pm, 1 at 7pm
    return { r: 255, g: 170, b: 80, a: 0.08 * t }
  } else if (h >= 19 || h < 6) {
    // Night: cool blue
    // Smooth transition at edges
    if (h >= 19 && h < 20) {
      const t = h - 19 // 0 at 7pm, 1 at 8pm
      return { r: 40, g: 60, b: 140, a: 0.12 * t }
    } else if (h >= 5 && h < 6) {
      const t = 6 - h // 1 at 5am, 0 at 6am
      return { r: 40, g: 60, b: 140, a: 0.12 * t }
    }
    return { r: 40, g: 60, b: 140, a: 0.12 }
  }

  return { r: 0, g: 0, b: 0, a: 0 }
}

/** Create initial particle array for a weather type */
export function createParticles(type: WeatherType, canvasW: number, canvasH: number): Particle[] {
  if (type === 'none' || type === 'sunshine') return []

  const count = type === 'rain' ? RAIN_PARTICLE_COUNT : SNOW_PARTICLE_COUNT
  const particles: Particle[] = []

  for (let i = 0; i < count; i++) {
    particles.push(createSingleParticle(type, canvasW, canvasH, true))
  }

  return particles
}

function createSingleParticle(type: WeatherType, canvasW: number, canvasH: number, randomY: boolean): Particle {
  if (type === 'rain') {
    return {
      x: Math.random() * canvasW,
      y: randomY ? Math.random() * canvasH : -10,
      vx: -20 + Math.random() * 10,
      vy: RAIN_SPEED + Math.random() * 50,
      size: 1 + Math.random() * 2,
      opacity: 0.2 + Math.random() * 0.15,
    }
  }

  // Snow
  return {
    x: Math.random() * canvasW,
    y: randomY ? Math.random() * canvasH : -10,
    vx: -10 + Math.random() * 20,
    vy: SNOW_SPEED + Math.random() * 15,
    size: 1 + Math.random() * 2,
    opacity: 0.3 + Math.random() * 0.15,
  }
}

/** Advance particle positions, wrap around edges */
export function updateParticles(particles: Particle[], dt: number, canvasW: number, canvasH: number, type: WeatherType): void {
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i]
    p.x += p.vx * dt
    p.y += p.vy * dt

    // Wrap around
    if (p.y > canvasH + 10) {
      const fresh = createSingleParticle(type, canvasW, canvasH, false)
      particles[i] = fresh
    }
    if (p.x < -10) p.x = canvasW + 10
    if (p.x > canvasW + 10) p.x = -10
  }
}

/** Render day/night tint overlay */
export function renderDayNight(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  tint: DayNightTint,
): void {
  if (tint.a <= 0) return
  ctx.save()
  ctx.fillStyle = `rgba(${tint.r}, ${tint.g}, ${tint.b}, ${tint.a})`
  ctx.fillRect(0, 0, w, h)
  ctx.restore()
}

/** Render weather particles */
export function renderWeather(
  ctx: CanvasRenderingContext2D,
  particles: Particle[],
  type: WeatherType,
  w: number,
  h: number,
): void {
  if (type === 'none') return

  ctx.save()

  if (type === 'sunshine') {
    // Diagonal yellow rays from top-left
    ctx.globalAlpha = 0.06
    const gradient = ctx.createLinearGradient(0, 0, w * 0.6, h * 0.6)
    gradient.addColorStop(0, 'rgba(255, 240, 150, 1)')
    gradient.addColorStop(1, 'rgba(255, 240, 150, 0)')
    ctx.fillStyle = gradient
    ctx.fillRect(0, 0, w, h)
    ctx.restore()
    return
  }

  if (type === 'rain') {
    for (const p of particles) {
      ctx.strokeStyle = `rgba(140, 180, 255, ${p.opacity})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(p.x, p.y)
      ctx.lineTo(p.x + p.vx * 0.02, p.y + p.size * 4)
      ctx.stroke()
    }
  } else if (type === 'snow') {
    for (const p of particles) {
      ctx.fillStyle = `rgba(255, 255, 255, ${p.opacity})`
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2)
      ctx.fill()
    }
  }

  ctx.restore()
}
