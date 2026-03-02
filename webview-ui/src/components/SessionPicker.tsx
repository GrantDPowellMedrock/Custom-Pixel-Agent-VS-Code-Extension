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
    __PIXEL_AGENTS_EMBED__?: boolean
    __PIXEL_AGENTS_VIEW_ALL__?: boolean
  }
}

const SESSION_POLL_INTERVAL_MS = 5000
const TAB_BAR_HEIGHT = 28

interface SessionPickerProps {
  onHeightChange?: (height: number) => void
  onViewAllChange?: (active: boolean) => void
}

export function SessionPicker({ onHeightChange, onViewAllChange }: SessionPickerProps) {
  const [sessions, setSessions] = useState<Session[]>([])
  const [viewAll, setViewAll] = useState(!!window.__PIXEL_AGENTS_VIEW_ALL__)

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

  const isViewAllRoute = !!window.__PIXEL_AGENTS_VIEW_ALL__
  const visible = isBrowser && !isEmbed && (sessions.length > 1 || isViewAllRoute)
  const totalHeight = visible ? TAB_BAR_HEIGHT : 0

  useEffect(() => { onHeightChange?.(totalHeight) }, [totalHeight, onHeightChange])
  useEffect(() => { onViewAllChange?.(visible && viewAll) }, [visible, viewAll, onViewAllChange])

  if (!visible) return null

  // Compute grid dimensions for "View All" mode
  const cols = Math.ceil(Math.sqrt(sessions.length))
  const rows = Math.ceil(sessions.length / cols)

  return (
    <>
      {/* Tab bar — always visible */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 200,
        display: 'flex', alignItems: 'center',
        background: 'var(--pixel-bg)', borderBottom: '2px solid var(--pixel-border)',
        padding: '0 4px', height: TAB_BAR_HEIGHT,
        fontFamily: "'FS Pixel Sans', monospace", fontSize: '18px',
        overflow: 'hidden',
      }}>
        {sessions.map((session) => {
          const isCurrent = session.port === currentPort
          const targetUrl = session.tunnelUrl || `http://localhost:${session.port}`
          return (
            <button
              key={session.pid}
              onClick={() => {
                if (viewAll) {
                  // Switch to that session's page
                  if (!isCurrent) {
                    window.location.href = targetUrl
                  } else {
                    setViewAll(false)
                  }
                } else if (!isCurrent) {
                  window.location.href = targetUrl
                }
              }}
              style={{
                padding: '2px 12px',
                background: !viewAll && isCurrent ? 'var(--pixel-accent)' : 'transparent',
                color: !viewAll && isCurrent ? '#fff' : 'var(--pixel-text-dim)',
                border: 'none',
                borderRight: '2px solid var(--pixel-border)',
                borderRadius: 0,
                cursor: !viewAll && isCurrent ? 'default' : 'pointer',
                fontFamily: "'FS Pixel Sans', monospace", fontSize: '18px',
                height: '100%', whiteSpace: 'nowrap',
              }}
            >
              {session.workspace}
            </button>
          )
        })}

        {/* View All button */}
        <button
          onClick={() => setViewAll(v => !v)}
          style={{
            marginLeft: 'auto',
            padding: '2px 12px',
            background: viewAll ? 'var(--pixel-accent)' : 'transparent',
            color: viewAll ? '#fff' : 'var(--pixel-text-dim)',
            border: 'none',
            borderLeft: '2px solid var(--pixel-border)',
            borderRadius: 0,
            cursor: 'pointer',
            fontFamily: "'FS Pixel Sans', monospace", fontSize: '18px',
            height: '100%', whiteSpace: 'nowrap',
          }}
        >
          {viewAll ? '\u25A3 Back' : '\u25A3 View All'}
        </button>
      </div>

      {/* Full-screen panel grid */}
      {viewAll && (
        <div style={{
          position: 'absolute',
          top: TAB_BAR_HEIGHT,
          left: 0, right: 0, bottom: 0,
          zIndex: 199,
          background: '#0a0a14',
          display: 'grid',
          gridTemplateColumns: `repeat(${cols}, 1fr)`,
          gridTemplateRows: `repeat(${rows}, 1fr)`,
          gap: 2,
        }}>
          {sessions.map((session) => {
            const url = session.tunnelUrl || `http://localhost:${session.port}`
            const embedUrl = url + (url.includes('?') ? '&' : '?') + 'embed=1'
            const isCurrent = session.port === currentPort
            return (
              <div key={session.pid} style={{
                display: 'flex', flexDirection: 'column',
                background: '#0a0a14',
                border: isCurrent ? '2px solid var(--pixel-accent)' : '2px solid #222244',
                overflow: 'hidden',
              }}>
                {/* Panel header */}
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '0 8px', height: 24, flexShrink: 0,
                  background: '#16161e', borderBottom: '1px solid #222244',
                  fontFamily: "'FS Pixel Sans', monospace", fontSize: '14px',
                }}>
                  <span style={{
                    color: '#8888aa',
                    overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                  }}>
                    <span style={{ color: '#44ff44', marginRight: 4, fontSize: '10px' }}>{'\u25CF'}</span>
                    {session.workspace}
                    {isCurrent && <span style={{ color: 'var(--pixel-accent)', marginLeft: 6, fontSize: '12px' }}>(current)</span>}
                  </span>
                  <button
                    onClick={() => {
                      if (isCurrent) {
                        setViewAll(false)
                      } else {
                        window.location.href = url
                      }
                    }}
                    title="Switch to this session"
                    style={{
                      background: 'transparent', border: 'none',
                      color: '#666688', cursor: 'pointer',
                      padding: '0 2px', fontSize: '12px',
                      fontFamily: "'FS Pixel Sans', monospace",
                    }}
                  >
                    &#x2197;
                  </button>
                </div>

                {/* Iframe */}
                <div style={{ flex: 1, position: 'relative' }}>
                  <iframe
                    src={embedUrl}
                    title={`Session: ${session.workspace}`}
                    style={{
                      width: '100%', height: '100%', border: 'none',
                      background: '#0a0a14',
                    }}
                  />
                </div>
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}
