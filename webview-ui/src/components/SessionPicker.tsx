import { useState, useEffect, useCallback, useRef } from 'react'

interface Session {
  port: number
  workspace: string
  pid: number
  tunnelUrl: string | null
  startedAt: string
}

declare global {
  interface Window {
    __PIXEL_AGENTS_BROWSER__?: boolean
    __PIXEL_AGENTS_PORT__?: number
    __PIXEL_AGENTS_EMBED__?: boolean
  }
}

const SESSION_POLL_INTERVAL_MS = 5000
const TAB_BAR_HEIGHT = 28
const DEFAULT_PANEL_HEIGHT = 220
const MIN_PANEL_HEIGHT = 80
const MAX_PANEL_HEIGHT = 600
const RESIZE_HANDLE_SIZE = 6
const DIVIDER_SIZE = 6
const MIN_PANEL_WIDTH_PCT = 10
const STORAGE_KEY_PINNED = 'pixel-agents-pinned-sessions'
const STORAGE_KEY_PANEL_HEIGHT = 'pixel-agents-panel-height'
const STORAGE_KEY_PANEL_WIDTHS = 'pixel-agents-panel-widths'

// ── localStorage helpers ──────────────────────────────────

function loadPinnedPorts(): Set<number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PINNED)
    if (raw) return new Set(JSON.parse(raw) as number[])
  } catch { /* ignore */ }
  return new Set()
}

function savePinnedPorts(ports: Set<number>): void {
  try { localStorage.setItem(STORAGE_KEY_PINNED, JSON.stringify([...ports])) } catch { /* ignore */ }
}

function loadPanelHeight(): number {
  try {
    const h = parseInt(localStorage.getItem(STORAGE_KEY_PANEL_HEIGHT) || '', 10)
    if (h >= MIN_PANEL_HEIGHT && h <= MAX_PANEL_HEIGHT) return h
  } catch { /* ignore */ }
  return DEFAULT_PANEL_HEIGHT
}

function savePanelHeight(h: number): void {
  try { localStorage.setItem(STORAGE_KEY_PANEL_HEIGHT, String(h)) } catch { /* ignore */ }
}

/** Load per-port width percentages: Record<port, pct> */
function loadPanelWidths(): Record<number, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PANEL_WIDTHS)
    if (raw) return JSON.parse(raw) as Record<number, number>
  } catch { /* ignore */ }
  return {}
}

function savePanelWidths(w: Record<number, number>): void {
  try { localStorage.setItem(STORAGE_KEY_PANEL_WIDTHS, JSON.stringify(w)) } catch { /* ignore */ }
}

// ── Component ─────────────────────────────────────────────

interface SessionPickerProps {
  onHeightChange?: (height: number) => void
}

export function SessionPicker({ onHeightChange }: SessionPickerProps) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [pinnedPorts, setPinnedPorts] = useState<Set<number>>(loadPinnedPorts)
  const [panelHeight, setPanelHeight] = useState(loadPanelHeight)
  const [panelWidths, setPanelWidths] = useState<Record<number, number>>(loadPanelWidths)

  // Vertical resize state
  const [vDragging, setVDragging] = useState(false)
  const vDragStartY = useRef(0)
  const vDragStartH = useRef(0)

  // Horizontal resize state
  const [hDragging, setHDragging] = useState(false)
  const hDragIndex = useRef(-1)
  const hDragStartX = useRef(0)
  const hDragStartWidths = useRef<number[]>([])
  const panelsContainerRef = useRef<HTMLDivElement>(null)

  const isBrowser = !!window.__PIXEL_AGENTS_BROWSER__
  const isEmbed = !!window.__PIXEL_AGENTS_EMBED__
  const currentPort = window.__PIXEL_AGENTS_PORT__

  // ── Fetch sessions ──────────────────────────────────────

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions')
      if (res.ok) setSessions((await res.json()) as Session[])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (!isBrowser) return
    fetchSessions()
    const interval = setInterval(fetchSessions, SESSION_POLL_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [isBrowser, fetchSessions])

  // Clean stale pinned ports
  useEffect(() => {
    if (pinnedPorts.size === 0 || sessions.length === 0) return
    const activePorts = new Set(sessions.map(s => s.port))
    let changed = false
    const next = new Set(pinnedPorts)
    for (const p of pinnedPorts) {
      if (!activePorts.has(p)) { next.delete(p); changed = true }
    }
    if (changed) { setPinnedPorts(next); savePinnedPorts(next) }
  }, [sessions, pinnedPorts])

  const togglePin = useCallback((port: number) => {
    setPinnedPorts(prev => {
      const next = new Set(prev)
      if (next.has(port)) next.delete(port); else next.add(port)
      savePinnedPorts(next)
      return next
    })
  }, [])

  // ── Vertical resize (panel height) ─────────────────────

  const handleVResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setVDragging(true)
    vDragStartY.current = e.clientY
    vDragStartH.current = panelHeight
  }, [panelHeight])

  useEffect(() => {
    if (!vDragging) return
    const onMove = (e: MouseEvent) => {
      const h = Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, vDragStartH.current + (e.clientY - vDragStartY.current)))
      setPanelHeight(h)
    }
    const onUp = () => { setVDragging(false); savePanelHeight(panelHeight) }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
  }, [vDragging, panelHeight])

  // ── Horizontal resize (panel widths) ───────────────────

  const handleHResizeStart = useCallback((e: React.MouseEvent, index: number, widths: number[]) => {
    e.preventDefault()
    setHDragging(true)
    hDragIndex.current = index
    hDragStartX.current = e.clientX
    hDragStartWidths.current = [...widths]
  }, [])

  useEffect(() => {
    if (!hDragging) return
    const onMove = (e: MouseEvent) => {
      const container = panelsContainerRef.current
      if (!container) return
      const totalW = container.clientWidth
      if (totalW === 0) return
      const idx = hDragIndex.current
      const deltaX = e.clientX - hDragStartX.current
      const deltaPct = (deltaX / totalW) * 100
      const ws = [...hDragStartWidths.current]
      const newLeft = ws[idx] + deltaPct
      const newRight = ws[idx + 1] - deltaPct
      if (newLeft < MIN_PANEL_WIDTH_PCT || newRight < MIN_PANEL_WIDTH_PCT) return
      ws[idx] = newLeft
      ws[idx + 1] = newRight
      // Write back to state — we'll map by port below
      setPanelWidths(prev => {
        const next = { ...prev }
        // We need the pinned sessions list to map index → port.
        // This is a bit indirect but works because the effect captures current pinnedSessions.
        return next
      })
      // Direct DOM update for smooth dragging — state syncs on mouseup
      const panels = container.children
      for (let i = 0; i < ws.length; i++) {
        const el = panels[i * 2] as HTMLElement | undefined // skip dividers (odd indices)
        if (el) el.style.width = `${ws[i]}%`
      }
      hDragStartWidths.current = ws
    }
    const onUp = () => {
      setHDragging(false)
      // Sync final widths to state + storage
      const ws = hDragStartWidths.current
      setPanelWidths(() => {
        // Rebuild from current pinnedSessions
        const next: Record<number, number> = {}
        const pins = pinnedSessionsRef.current
        for (let i = 0; i < pins.length; i++) {
          if (i < ws.length) next[pins[i].port] = ws[i]
        }
        savePanelWidths(next)
        return next
      })
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
  }, [hDragging])

  // ── Compute pinned sessions ─────────────────────────────
  // Include ALL pinned ports — the current session's iframe uses ?embed to prevent recursion
  const pinnedSessions = sessions.filter(s => pinnedPorts.has(s.port))
  const pinnedSessionsRef = useRef(pinnedSessions)
  pinnedSessionsRef.current = pinnedSessions

  const visible = isBrowser && !isEmbed && sessions.length > 1
  const hasPanels = pinnedSessions.length > 0
  const totalHeight = visible ? TAB_BAR_HEIGHT + (hasPanels ? panelHeight + RESIZE_HANDLE_SIZE : 0) : 0

  useEffect(() => { onHeightChange?.(totalHeight) }, [totalHeight, onHeightChange])

  if (!visible) return null

  // Compute width percentages for each pinned panel
  const equalPct = pinnedSessions.length > 0 ? 100 / pinnedSessions.length : 100
  const widths = pinnedSessions.map(s => {
    const saved = panelWidths[s.port]
    return saved !== undefined ? saved : equalPct
  })
  // Normalize to 100%
  const sum = widths.reduce((a, b) => a + b, 0)
  if (sum > 0 && Math.abs(sum - 100) > 0.5) {
    const scale = 100 / sum
    for (let i = 0; i < widths.length; i++) widths[i] *= scale
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 200,
        display: 'flex',
        flexDirection: 'column',
        userSelect: (vDragging || hDragging) ? 'none' : undefined,
      }}
    >
      {/* Tab bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 0,
          background: 'var(--pixel-bg)',
          borderBottom: '2px solid var(--pixel-border)',
          padding: '0 4px',
          height: TAB_BAR_HEIGHT,
          fontFamily: "'FS Pixel Sans', monospace",
          fontSize: '18px',
          overflow: 'hidden',
          flexShrink: 0,
        }}
      >
        {sessions.map((session) => {
          const isCurrent = session.port === currentPort
          const isPinned = pinnedPorts.has(session.port)
          const targetUrl = session.tunnelUrl || `http://localhost:${session.port}`
          return (
            <div
              key={session.pid}
              style={{
                display: 'flex',
                alignItems: 'center',
                height: '100%',
                borderRight: '2px solid var(--pixel-border)',
              }}
            >
              <button
                onClick={() => { if (!isCurrent) window.location.href = targetUrl }}
                style={{
                  padding: '2px 8px',
                  background: isCurrent ? 'var(--pixel-accent)' : 'transparent',
                  color: isCurrent ? '#fff' : 'var(--pixel-text-dim)',
                  border: 'none',
                  borderRadius: 0,
                  cursor: isCurrent ? 'default' : 'pointer',
                  fontFamily: "'FS Pixel Sans', monospace",
                  fontSize: '18px',
                  height: '100%',
                  whiteSpace: 'nowrap',
                }}
              >
                {session.workspace}
              </button>
              <button
                onClick={() => togglePin(session.port)}
                title={isPinned ? 'Unpin session panel' : 'Pin session panel'}
                style={{
                  padding: '2px 4px',
                  background: isPinned ? 'var(--pixel-accent)' : 'transparent',
                  color: isPinned ? '#fff' : 'var(--pixel-text-dim)',
                  border: 'none',
                  borderRadius: 0,
                  cursor: 'pointer',
                  fontFamily: "'FS Pixel Sans', monospace",
                  fontSize: '14px',
                  height: '100%',
                  opacity: isPinned ? 1 : 0.6,
                }}
              >
                {'\u{1F4CC}'}
              </button>
            </div>
          )
        })}
      </div>

      {/* Pinned session panels */}
      {hasPanels && (
        <>
          <div
            ref={panelsContainerRef}
            style={{
              display: 'flex',
              height: panelHeight,
              background: '#000',
              flexShrink: 0,
            }}
          >
            {pinnedSessions.map((session, i) => {
              const url = session.tunnelUrl || `http://localhost:${session.port}`
              const embedUrl = url + (url.includes('?') ? '&' : '?') + 'embed=1'
              return (
                <PanelWithDivider
                  key={session.pid}
                  session={session}
                  embedUrl={embedUrl}
                  navigateUrl={url}
                  width={widths[i]}
                  showDivider={i < pinnedSessions.length - 1}
                  onUnpin={() => togglePin(session.port)}
                  onDividerDrag={(e) => handleHResizeStart(e, i, widths)}
                  isAnyDragging={hDragging}
                />
              )
            })}
          </div>

          {/* Vertical resize handle */}
          <div
            onMouseDown={handleVResizeStart}
            style={{
              height: RESIZE_HANDLE_SIZE,
              background: vDragging ? 'var(--pixel-accent)' : 'var(--pixel-bg)',
              borderBottom: '2px solid var(--pixel-border)',
              cursor: 'ns-resize',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <div style={{ width: 30, height: 2, background: 'var(--pixel-border)' }} />
          </div>
        </>
      )}

      {/* Pointer-blocking overlay during drag to keep iframe from stealing mouse events */}
      {(vDragging || hDragging) && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, cursor: vDragging ? 'ns-resize' : 'ew-resize' }} />
      )}
    </div>
  )
}

// ── Panel sub-component ───────────────────────────────────

interface PanelProps {
  session: Session
  embedUrl: string
  navigateUrl: string
  width: number
  showDivider: boolean
  onUnpin: () => void
  onDividerDrag: (e: React.MouseEvent) => void
  isAnyDragging: boolean
}

function PanelWithDivider({ session, embedUrl, navigateUrl, width, showDivider, onUnpin, onDividerDrag, isAnyDragging }: PanelProps) {
  return (
    <>
      <div
        style={{
          width: `${width}%`,
          display: 'flex',
          flexDirection: 'column',
          minWidth: 0,
          flexShrink: 0,
          flexGrow: 0,
        }}
      >
        {/* Panel header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '1px 6px',
            background: 'var(--pixel-bg)',
            borderBottom: '1px solid var(--pixel-border)',
            fontFamily: "'FS Pixel Sans', monospace",
            fontSize: '14px',
            color: 'var(--pixel-text-dim)',
            flexShrink: 0,
            height: 20,
          }}
        >
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {session.workspace}
          </span>
          <div style={{ display: 'flex', gap: 2, flexShrink: 0 }}>
            <button
              onClick={() => { window.location.href = navigateUrl }}
              title="Go to this session"
              style={{
                background: 'transparent', border: 'none', color: 'var(--pixel-text-dim)',
                cursor: 'pointer', padding: '0 2px', fontSize: '12px',
                fontFamily: "'FS Pixel Sans', monospace",
              }}
            >
              &#x2197;
            </button>
            <button
              onClick={onUnpin}
              title="Unpin"
              style={{
                background: 'transparent', border: 'none', color: 'var(--pixel-text-dim)',
                cursor: 'pointer', padding: '0 2px', fontSize: '12px',
                fontFamily: "'FS Pixel Sans', monospace",
              }}
            >
              &#x2715;
            </button>
          </div>
        </div>
        {/* Embedded session iframe */}
        <iframe
          src={embedUrl}
          title={`Session: ${session.workspace}`}
          style={{
            flex: 1,
            width: '100%',
            border: 'none',
            background: '#000',
            pointerEvents: isAnyDragging ? 'none' : 'auto',
          }}
        />
      </div>
      {/* Horizontal divider between panels */}
      {showDivider && (
        <div
          onMouseDown={onDividerDrag}
          style={{
            width: DIVIDER_SIZE,
            cursor: 'ew-resize',
            background: 'var(--pixel-border)',
            flexShrink: 0,
            position: 'relative',
            zIndex: 1,
          }}
        />
      )}
    </>
  )
}
