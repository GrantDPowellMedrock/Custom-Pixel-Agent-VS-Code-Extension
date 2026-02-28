import { useRef, useEffect, useCallback, useState } from 'react'
import type { OfficeState } from '../office/engine/officeState.js'
import { TileType, TILE_SIZE } from '../office/types.js'
import type { FloorColor } from '../office/types.js'
import { WALL_COLOR } from '../office/floorTiles.js'
import { wallColorToHex } from '../office/wallTiles.js'
import { FALLBACK_FLOOR_COLOR } from '../constants.js'
import {
  MINIMAP_MAX_WIDTH,
  MINIMAP_MAX_HEIGHT,
  MINIMAP_OPACITY,
  MINIMAP_UPDATE_INTERVAL_MS,
  MINIMAP_AGENT_DOT_RADIUS,
  MINIMAP_VIEWPORT_STROKE_WIDTH,
  MINIMAP_BOTTOM_PX,
  MINIMAP_RIGHT_PX,
  MINIMAP_PULSE_INTERVAL_MS,
} from '../constants.js'

/** Agent dot colors by palette index */
const AGENT_DOT_COLORS = [
  '#ff4444', // 0 = red
  '#4488ff', // 1 = blue
  '#44cc66', // 2 = green
  '#ffcc00', // 3 = yellow
  '#bb66ff', // 4 = purple
  '#00cccc', // 5 = cyan
] as const

/** Darker shade for furniture blocks */
const FURNITURE_BLOCK_COLOR = 'rgba(0, 0, 0, 0.35)'

interface MinimapProps {
  officeState: OfficeState
  zoom: number
  panRef: React.MutableRefObject<{ x: number; y: number }>
  containerRef: React.RefObject<HTMLDivElement | null>
  onPanChange: (x: number, y: number) => void
  visible: boolean
  onClose: () => void
}

/** Convert a FloorColor to a simple hex for minimap floor tiles */
function floorColorToSimpleHex(color: FloorColor): string {
  // Rough approximation: use hue/saturation/brightness to generate a visible color
  const h = color.h
  const s = Math.max(0, Math.min(100, color.colorize ? color.s : 30 + color.s * 0.3))
  const l = Math.max(10, Math.min(90, 40 + color.b * 0.4))
  return `hsl(${h}, ${s}%, ${l}%)`
}

export function Minimap({ officeState, zoom, panRef, containerRef, onPanChange, visible, onClose }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [hovered, setHovered] = useState(false)
  const pulseRef = useRef(false)

  // Compute minimap dimensions based on office grid
  const layout = officeState.getLayout()
  const gridCols = layout.cols
  const gridRows = layout.rows

  // Scale to fit grid into max dimensions, maintaining aspect ratio
  const scaleX = MINIMAP_MAX_WIDTH / gridCols
  const scaleY = MINIMAP_MAX_HEIGHT / gridRows
  const tileScale = Math.min(scaleX, scaleY)
  const canvasWidth = Math.ceil(gridCols * tileScale)
  const canvasHeight = Math.ceil(gridRows * tileScale)

  // Render minimap at 10fps
  useEffect(() => {
    if (!visible) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // Pulse toggle for active agent dots
    const pulseInterval = setInterval(() => {
      pulseRef.current = !pulseRef.current
    }, MINIMAP_PULSE_INTERVAL_MS)

    const renderInterval = setInterval(() => {
      const currentLayout = officeState.getLayout()
      const cols = currentLayout.cols
      const rows = currentLayout.rows
      const tileMap = officeState.tileMap
      const tileColors = currentLayout.tileColors

      ctx.clearRect(0, 0, canvas.width, canvas.height)

      // Draw tiles
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const tile = tileMap[r]?.[c]
          if (tile === undefined) continue

          // Skip VOID tiles (transparent)
          if (tile === TileType.VOID) continue

          const x = c * tileScale
          const y = r * tileScale

          if (tile === TileType.WALL) {
            // Wall tiles: dark color
            const colorIdx = r * cols + c
            const wallColor = tileColors?.[colorIdx]
            ctx.fillStyle = wallColor ? wallColorToHex(wallColor) : WALL_COLOR
            ctx.fillRect(x, y, tileScale, tileScale)
          } else {
            // Floor tiles: use tile color or fallback
            const colorIdx = r * cols + c
            const tileColor = tileColors?.[colorIdx]
            if (tileColor) {
              ctx.fillStyle = floorColorToSimpleHex(tileColor)
            } else {
              ctx.fillStyle = FALLBACK_FLOOR_COLOR
            }
            ctx.fillRect(x, y, tileScale, tileScale)
          }
        }
      }

      // Draw furniture as darker blocks
      for (const item of currentLayout.furniture) {
        const fX = item.col * tileScale
        const fY = item.row * tileScale
        // Just draw a 1-tile-ish block for each furniture piece
        ctx.fillStyle = FURNITURE_BLOCK_COLOR
        ctx.fillRect(fX, fY, tileScale, tileScale)
      }

      // Draw agent dots
      const characters = officeState.getCharacters()
      for (const ch of characters) {
        // Skip despawning characters
        if (ch.matrixEffect === 'despawn') continue

        const dotX = (ch.x / TILE_SIZE) * tileScale
        const dotY = (ch.y / TILE_SIZE) * tileScale
        const colorIndex = ch.palette % AGENT_DOT_COLORS.length
        const color = AGENT_DOT_COLORS[colorIndex]

        ctx.beginPath()
        ctx.arc(dotX, dotY, MINIMAP_AGENT_DOT_RADIUS, 0, Math.PI * 2)

        // Active agents pulse
        if (ch.isActive) {
          ctx.globalAlpha = pulseRef.current ? 1.0 : 0.4
        } else {
          ctx.globalAlpha = 0.8
        }
        ctx.fillStyle = color
        ctx.fill()
        ctx.globalAlpha = 1.0
      }

      // Draw viewport rectangle
      const container = containerRef.current
      if (container) {
        const rect = container.getBoundingClientRect()
        const dpr = window.devicePixelRatio || 1
        const canvasW = Math.round(rect.width * dpr)
        const canvasH = Math.round(rect.height * dpr)

        // The main canvas computes offset as:
        // offsetX = floor((canvasW - mapW) / 2) + round(panX)
        // offsetY = floor((canvasH - mapH) / 2) + round(panY)
        const mapW = cols * TILE_SIZE * zoom
        const mapH = rows * TILE_SIZE * zoom
        const offsetX = Math.floor((canvasW - mapW) / 2) + Math.round(panRef.current.x)
        const offsetY = Math.floor((canvasH - mapH) / 2) + Math.round(panRef.current.y)

        // Viewport in world (sprite pixel) coords
        const worldLeft = -offsetX / zoom
        const worldTop = -offsetY / zoom
        const worldWidth = canvasW / zoom
        const worldHeight = canvasH / zoom

        // Convert to minimap coords
        const vpX = (worldLeft / TILE_SIZE) * tileScale
        const vpY = (worldTop / TILE_SIZE) * tileScale
        const vpW = (worldWidth / TILE_SIZE) * tileScale
        const vpH = (worldHeight / TILE_SIZE) * tileScale

        ctx.strokeStyle = '#ffffff'
        ctx.lineWidth = MINIMAP_VIEWPORT_STROKE_WIDTH
        ctx.strokeRect(vpX, vpY, vpW, vpH)
      }
    }, MINIMAP_UPDATE_INTERVAL_MS)

    return () => {
      clearInterval(renderInterval)
      clearInterval(pulseInterval)
    }
  }, [visible, officeState, zoom, panRef, containerRef, tileScale, canvasWidth, canvasHeight])

  // Click to pan the main canvas to that position
  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const canvas = canvasRef.current
      if (!canvas) return
      const rect = canvas.getBoundingClientRect()
      const clickX = e.clientX - rect.left
      const clickY = e.clientY - rect.top

      // Convert minimap coords to world (tile) coords
      const targetTileCol = clickX / tileScale
      const targetTileRow = clickY / tileScale

      // Convert to world pixel coords (center of that position)
      const targetWorldX = targetTileCol * TILE_SIZE
      const targetWorldY = targetTileRow * TILE_SIZE

      // Compute the pan offset to center the main canvas on this position
      const currentLayout = officeState.getLayout()
      const mapW = currentLayout.cols * TILE_SIZE * zoom
      const mapH = currentLayout.rows * TILE_SIZE * zoom
      const newPanX = mapW / 2 - targetWorldX * zoom
      const newPanY = mapH / 2 - targetWorldY * zoom

      // Clear camera follow so manual pan sticks
      officeState.cameraFollowId = null
      onPanChange(newPanX, newPanY)
    },
    [officeState, zoom, tileScale, onPanChange],
  )

  if (!visible) return null

  return (
    <div
      style={{
        position: 'absolute',
        bottom: MINIMAP_BOTTOM_PX,
        right: MINIMAP_RIGHT_PX,
        zIndex: 'var(--pixel-controls-z)' as unknown as number,
        opacity: hovered ? 1.0 : MINIMAP_OPACITY,
        transition: 'opacity 0.15s ease',
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Close button */}
      <button
        onClick={(e) => {
          e.stopPropagation()
          onClose()
        }}
        style={{
          position: 'absolute',
          top: -1,
          right: -1,
          width: 16,
          height: 16,
          padding: 0,
          background: 'var(--pixel-bg)',
          color: 'var(--pixel-close-text)',
          border: '1px solid var(--pixel-border)',
          borderRadius: 0,
          cursor: 'pointer',
          fontSize: '10px',
          lineHeight: '14px',
          textAlign: 'center',
          zIndex: 1,
          display: hovered ? 'block' : 'none',
        }}
        title="Hide minimap"
      >
        X
      </button>
      <canvas
        ref={canvasRef}
        width={canvasWidth}
        height={canvasHeight}
        onClick={handleClick}
        style={{
          display: 'block',
          border: '2px solid var(--pixel-border)',
          boxShadow: 'var(--pixel-shadow)',
          background: 'var(--pixel-bg)',
          cursor: 'pointer',
          imageRendering: 'pixelated',
        }}
      />
    </div>
  )
}
