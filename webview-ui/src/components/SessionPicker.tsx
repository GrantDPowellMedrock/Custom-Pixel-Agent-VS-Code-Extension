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
  }
}

const SESSION_POLL_INTERVAL_MS = 5000
const TAB_BAR_HEIGHT = 28
const DEFAULT_PANEL_HEIGHT = 220
const MIN_PANEL_HEIGHT = 80
const MAX_PANEL_HEIGHT = 600
const RESIZE_HANDLE_HEIGHT = 6
const STORAGE_KEY_PINNED = 'pixel-agents-pinned-sessions'
const STORAGE_KEY_PANEL_HEIGHT = 'pixel-agents-panel-height'

/** Load pinned ports from localStorage */
function loadPinnedPorts(): Set<number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PINNED)
    if (raw) {
      const arr = JSON.parse(raw) as number[]
      return new Set(arr)
    }
  } catch { /* ignore */ }
  return new Set()
}

/** Save pinned ports to localStorage */
function savePinnedPorts(ports: Set<number>): void {
  try {
    localStorage.setItem(STORAGE_KEY_PINNED, JSON.stringify([...ports]))
  } catch { /* ignore */ }
}

/** Load panel height from localStorage */
function loadPanelHeight(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PANEL_HEIGHT)
    if (raw) {
      const h = parseInt(raw, 10)
      if (h >= MIN_PANEL_HEIGHT && h <= MAX_PANEL_HEIGHT) return h
    }
  } catch { /* ignore */ }
  return DEFAULT_PANEL_HEIGHT
}

/** Save panel height to localStorage */
function savePanelHeight(h: number): void {
  try {
    localStorage.setItem(STORAGE_KEY_PANEL_HEIGHT, String(h))
  } catch { /* ignore */ }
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
  const dragStartHeight = useRef(0)
  const isBrowser = !!window.__PIXEL_AGENTS_BROWSER__
  const currentPort = window.__PIXEL_AGENTS_PORT__

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetch('/api/sessions')
      if (res.ok) {
        const data = (await res.json()) as Session[]
        setSessions(data)
      }
    } catch {
      // Server might be unavailable
    }
  }, [])

  useEffect(() => {
    if (!isBrowser) return
    fetchSessions()
    const interval = setInterval(fetchSessions, SESSION_POLL_INTERVAL_MS)
    return () => clearInterval(interval)
  }, [isBrowser, fetchSessions])

  // Clean up pinned ports that no longer exist in sessions
  useEffect(() => {
    if (pinnedPorts.size === 0 || sessions.length === 0) return
    const activePorts = new Set(sessions.map(s => s.port))
    let changed = false
    const next = new Set(pinnedPorts)
    for (const p of pinnedPorts) {
      if (!activePorts.has(p)) {
        next.delete(p)
        changed = true
      }
    }
    if (changed) {
      setPinnedPorts(next)
      savePinnedPorts(next)
    }
  }, [sessions, pinnedPorts])

  // Persist pinned ports whenever they change
  const togglePin = useCallback((port: number) => {
    setPinnedPorts(prev => {
      const next = new Set(prev)
      if (next.has(port)) {
        next.delete(port)
      } else {
        next.add(port)
      }
      savePinnedPorts(next)
      return next
    })
  }, [])

  // Resize drag handlers
  const handleResizeStart = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
    setIsDragging(true)
    dragStartY.current = e.clientY
    dragStartHeight.current = panelHeight
  }, [panelHeight])

  useEffect(() => {
    if (!isDragging) return
    const handleMove = (e: MouseEvent) => {
      const delta = e.clientY - dragStartY.current
      const newHeight = Math.min(MAX_PANEL_HEIGHT, Math.max(MIN_PANEL_HEIGHT, dragStartHeight.current + delta))
      setPanelHeight(newHeight)
    }
    const handleUp = () => {
      setIsDragging(false)
      savePanelHeight(panelHeight)
    }
    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)
    return () => {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }
  }, [isDragging, panelHeight])

  // Panels: show all pinned sessions except the one we're currently viewing (avoid recursive iframe)
  const pinnedSessions = sessions.filter(s => pinnedPorts.has(s.port) && s.port !== currentPort)
  const visible = isBrowser && sessions.length > 1
  const hasPanels = pinnedSessions.length > 0
  const totalHeight = visible ? TAB_BAR_HEIGHT + (hasPanels ? panelHeight + RESIZE_HANDLE_HEIGHT : 0) : 0

  useEffect(() => {
    onHeightChange?.(totalHeight)
  }, [totalHeight, onHeightChange])

  if (!visible) return null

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
                onClick={() => {
                  if (!isCurrent) {
                    window.location.href = targetUrl
                  }
                }}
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
              {/* Pin button — available on all sessions */}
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
            style={{
              display: 'flex',
              height: panelHeight,
              background: '#000',
            }}
          >
            {pinnedSessions.map((session, i) => {
              const url = session.tunnelUrl || `http://localhost:${session.port}`
              return (
                <div
                  key={session.pid}
                  style={{
                    flex: 1,
                    display: 'flex',
                    flexDirection: 'column',
                    borderRight: i < pinnedSessions.length - 1 ? '2px solid var(--pixel-border)' : 'none',
                    minWidth: 0,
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
                        onClick={() => { window.location.href = url }}
                        title="Go to this session"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--pixel-text-dim)',
                          cursor: 'pointer',
                          padding: '0 2px',
                          fontSize: '12px',
                          fontFamily: "'FS Pixel Sans', monospace",
                        }}
                      >
                        &#x2197;
                      </button>
                      <button
                        onClick={() => togglePin(session.port)}
                        title="Unpin"
                        style={{
                          background: 'transparent',
                          border: 'none',
                          color: 'var(--pixel-text-dim)',
                          cursor: 'pointer',
                          padding: '0 2px',
                          fontSize: '12px',
                          fontFamily: "'FS Pixel Sans', monospace",
                        }}
                      >
                        &#x2715;
                      </button>
                    </div>
                  </div>
                  {/* Embedded session iframe */}
                  <iframe
                    src={url}
                    title={`Session: ${session.workspace}`}
                    style={{
                      flex: 1,
                      width: '100%',
                      border: 'none',
                      background: '#000',
                    }}
                  />
                </div>
              )
            })}
          </div>

          {/* Resize handle */}
          <div
            onMouseDown={handleResizeStart}
            style={{
              height: RESIZE_HANDLE_HEIGHT,
              background: isDragging ? 'var(--pixel-accent)' : 'var(--pixel-bg)',
              borderBottom: '2px solid var(--pixel-border)',
              cursor: 'ns-resize',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
              transition: isDragging ? 'none' : 'background 0.15s',
            }}
          >
            {/* Grip dots */}
            <div style={{
              width: 30,
              height: 2,
              background: 'var(--pixel-border)',
              borderRadius: 0,
            }} />
          </div>
        </>
      )}
    </div>
  )
}
