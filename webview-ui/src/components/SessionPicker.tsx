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
const DEFAULT_PANEL_HEIGHT = 280
const MIN_PANEL_HEIGHT = 100
const MAX_PANEL_HEIGHT = 800
const STORAGE_KEY_PINNED = 'pixel-agents-pinned-sessions'
const STORAGE_KEY_PANEL_HEIGHT = 'pixel-agents-panel-height'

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

interface SessionPickerProps {
  onHeightChange?: (height: number) => void
}

export function SessionPicker({ onHeightChange }: SessionPickerProps) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [pinnedPorts, setPinnedPorts] = useState<Set<number>>(loadPinnedPorts)
  const [panelHeight, setPanelHeight] = useState(loadPanelHeight)
  const [isDragging, setIsDragging] = useState(false)
  const dragStartY = useRef(0)
  const dragStartH = useRef(0)

  const isBrowser = !!window.__PIXEL_AGENTS_BROWSER__
  const isEmbed = !!window.__PIXEL_AGENTS_EMBED__
  const currentPort = window.__PIXEL_AGENTS_PORT__

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions')
      if (res.ok) setSessions((await res.json()) as Session[])
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (!isBrowser) return
    fetchSessions()
    const iv = setInterval(fetchSessions, SESSION_POLL_INTERVAL_MS)
    return () => clearInterval(iv)
  }, [isBrowser, fetchSessions])

  // Clean stale pinned ports
  useEffect(() => {
    if (pinnedPorts.size === 0 || sessions.length === 0) return
    const live = new Set(sessions.map(s => s.port))
    let changed = false
    const next = new Set(pinnedPorts)
    for (const p of pinnedPorts) {
      if (!live.has(p)) { next.delete(p); changed = true }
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

  // ── Vertical resize ─────────────────────────────────────

  const onResizeDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
    dragStartY.current = e.clientY
    dragStartH.current = panelHeight
  }, [panelHeight])

  useEffect(() => {
    if (!isDragging) return
    const onMove = (e: MouseEvent) => {
      setPanelHeight(Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, dragStartH.current + (e.clientY - dragStartY.current))))
    }
    const onUp = () => {
      setIsDragging(false)
      setPanelHeight(h => { savePanelHeight(h); return h })
    }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
  }, [isDragging])

  // ── Computed values ─────────────────────────────────────

  // All pinned sessions show as panels (including current — iframe uses ?embed to avoid recursion)
  const pinnedSessions = sessions.filter(s => pinnedPorts.has(s.port))
  const visible = isBrowser && !isEmbed && sessions.length > 1
  const hasPanels = pinnedSessions.length > 0
  const totalHeight = visible ? TAB_BAR_HEIGHT + (hasPanels ? panelHeight + 8 : 0) : 0

  useEffect(() => { onHeightChange?.(totalHeight) }, [totalHeight, onHeightChange])

  // Embedded pages (loaded in iframes) don't show the session bar
  if (!visible) return null

  return (
    <div style={{
      position: 'absolute', top: 0, left: 0, right: 0, zIndex: 200,
      display: 'flex', flexDirection: 'column',
      userSelect: isDragging ? 'none' : undefined,
    }}>
      {/* ── Tab bar ── */}
      <div style={{
        display: 'flex', alignItems: 'center',
        background: 'var(--pixel-bg)', borderBottom: '2px solid var(--pixel-border)',
        padding: '0 4px', height: TAB_BAR_HEIGHT,
        fontFamily: "'FS Pixel Sans', monospace", fontSize: '18px',
        overflow: 'hidden', flexShrink: 0,
      }}>
        {sessions.map((session) => {
          const isCurrent = session.port === currentPort
          const isPinned = pinnedPorts.has(session.port)
          const targetUrl = session.tunnelUrl || `http://localhost:${session.port}`
          return (
            <div key={session.pid} style={{
              display: 'flex', alignItems: 'center', height: '100%',
              borderRight: '2px solid var(--pixel-border)',
            }}>
              <button
                onClick={() => { if (!isCurrent) window.location.href = targetUrl }}
                style={{
                  padding: '2px 8px',
                  background: isCurrent ? 'var(--pixel-accent)' : 'transparent',
                  color: isCurrent ? '#fff' : 'var(--pixel-text-dim)',
                  border: 'none', borderRadius: 0,
                  cursor: isCurrent ? 'default' : 'pointer',
                  fontFamily: "'FS Pixel Sans', monospace", fontSize: '18px',
                  height: '100%', whiteSpace: 'nowrap',
                }}
              >
                {session.workspace}
              </button>
              <button
                onClick={() => togglePin(session.port)}
                title={isPinned ? 'Unpin' : 'Pin to panel'}
                style={{
                  padding: '2px 4px',
                  background: isPinned ? 'var(--pixel-accent)' : 'transparent',
                  color: isPinned ? '#fff' : 'var(--pixel-text-dim)',
                  border: 'none', borderRadius: 0, cursor: 'pointer',
                  fontFamily: "'FS Pixel Sans', monospace", fontSize: '14px',
                  height: '100%', opacity: isPinned ? 1 : 0.6,
                }}
              >
                {'\u{1F4CC}'}
              </button>
            </div>
          )
        })}
      </div>

      {/* ── CCTV Panel Grid ── */}
      {hasPanels && (
        <>
          <div style={{
            display: 'flex', height: panelHeight,
            background: '#0a0a14', flexShrink: 0,
          }}>
            {pinnedSessions.map((session, i) => (
              <CCTVPanel
                key={session.pid}
                session={session}
                isLast={i === pinnedSessions.length - 1}
                onUnpin={() => togglePin(session.port)}
                iframeDisabled={isDragging}
              />
            ))}
          </div>

          {/* Resize handle */}
          <div
            onMouseDown={onResizeDown}
            style={{
              height: 6, cursor: 'ns-resize', flexShrink: 0,
              background: isDragging ? 'var(--pixel-accent)' : 'var(--pixel-bg)',
              borderBottom: '2px solid var(--pixel-border)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}
          >
            <div style={{ width: 40, height: 2, background: 'var(--pixel-border)' }} />
          </div>
        </>
      )}

      {/* Block iframes from stealing mouse during resize */}
      {isDragging && <div style={{ position: 'fixed', inset: 0, zIndex: 9999, cursor: 'ns-resize' }} />}
    </div>
  )
}

// ── CCTV Panel ────────────────────────────────────────────

function CCTVPanel({ session, isLast, onUnpin, iframeDisabled }: {
  session: Session
  isLast: boolean
  onUnpin: () => void
  iframeDisabled: boolean
}) {
  const [loaded, setLoaded] = useState(false)
  const url = session.tunnelUrl || `http://localhost:${session.port}`
  const embedUrl = url + (url.includes('?') ? '&' : '?') + 'embed=1'

  return (
    <div style={{
      flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0,
      borderRight: isLast ? 'none' : '2px solid var(--pixel-border)',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 6px', height: 22, flexShrink: 0,
        background: '#16161e', borderBottom: '1px solid var(--pixel-border)',
        fontFamily: "'FS Pixel Sans', monospace", fontSize: '14px',
      }}>
        <span style={{
          color: '#8888aa', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
        }}>
          <span style={{ color: '#44ff44', marginRight: 4, fontSize: '10px' }}>{'\u25CF'}</span>
          {session.workspace}
        </span>
        <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
          <button
            onClick={() => { window.location.href = url }}
            title="Switch to this session"
            style={headerBtnStyle}
          >
            &#x2197;
          </button>
          <button onClick={onUnpin} title="Unpin" style={headerBtnStyle}>
            &#x2715;
          </button>
        </div>
      </div>

      {/* Feed */}
      <div style={{ flex: 1, position: 'relative', background: '#0a0a14' }}>
        {!loaded && (
          <div style={{
            position: 'absolute', inset: 0,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontFamily: "'FS Pixel Sans', monospace", fontSize: '16px',
            color: '#444466',
          }}>
            Connecting...
          </div>
        )}
        <iframe
          src={embedUrl}
          title={`Session: ${session.workspace}`}
          onLoad={() => setLoaded(true)}
          style={{
            width: '100%', height: '100%', border: 'none',
            background: 'transparent',
            pointerEvents: iframeDisabled ? 'none' : 'auto',
            opacity: loaded ? 1 : 0,
          }}
        />
      </div>
    </div>
  )
}

const headerBtnStyle: React.CSSProperties = {
  background: 'transparent', border: 'none',
  color: '#666688', cursor: 'pointer',
  padding: '0 2px', fontSize: '12px',
  fontFamily: "'FS Pixel Sans', monospace",
}
