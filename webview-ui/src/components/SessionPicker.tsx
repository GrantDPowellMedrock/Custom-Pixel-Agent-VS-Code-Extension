import { useState, useEffect, useCallback } from 'react'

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
const PANEL_HEIGHT = 220

interface SessionPickerProps {
  /** Called whenever the total height of the session picker changes (tab bar + pinned panels) */
  onHeightChange?: (height: number) => void
}

export function SessionPicker({ onHeightChange }: SessionPickerProps) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [pinnedPorts, setPinnedPorts] = useState<Set<number>>(new Set())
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
    if (pinnedPorts.size === 0) return
    const activePorts = new Set(sessions.map(s => s.port))
    let changed = false
    const next = new Set(pinnedPorts)
    for (const p of pinnedPorts) {
      if (!activePorts.has(p)) {
        next.delete(p)
        changed = true
      }
    }
    if (changed) setPinnedPorts(next)
  }, [sessions, pinnedPorts])

  // Report height changes
  const pinnedSessions = sessions.filter(s => pinnedPorts.has(s.port) && s.port !== currentPort)
  const visible = isBrowser && sessions.length > 1
  const totalHeight = visible ? TAB_BAR_HEIGHT + (pinnedSessions.length > 0 ? PANEL_HEIGHT : 0) : 0

  useEffect(() => {
    onHeightChange?.(totalHeight)
  }, [totalHeight, onHeightChange])

  if (!visible) return null

  const togglePin = (port: number) => {
    setPinnedPorts(prev => {
      const next = new Set(prev)
      if (next.has(port)) {
        next.delete(port)
      } else {
        next.add(port)
      }
      return next
    })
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
              {/* Pin button — only for non-current sessions */}
              {!isCurrent && (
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
                  {isPinned ? '\u{1F4CC}' : '\u{1F4CC}'}
                </button>
              )}
            </div>
          )
        })}
      </div>

      {/* Pinned session panels */}
      {pinnedSessions.length > 0 && (
        <div
          style={{
            display: 'flex',
            height: PANEL_HEIGHT,
            borderBottom: '2px solid var(--pixel-border)',
            background: '#000',
          }}
        >
          {pinnedSessions.map((session) => {
            const url = session.tunnelUrl || `http://localhost:${session.port}`
            return (
              <div
                key={session.pid}
                style={{
                  flex: 1,
                  display: 'flex',
                  flexDirection: 'column',
                  borderRight: '2px solid var(--pixel-border)',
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
      )}
    </div>
  )
}
