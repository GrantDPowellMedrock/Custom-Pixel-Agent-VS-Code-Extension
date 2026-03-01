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

export function SessionPicker() {
  const [sessions, setSessions] = useState<Session[]>([])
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

  // Don't render if not in browser mode or only 1 session
  if (!isBrowser || sessions.length <= 1) return null

  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        zIndex: 200,
        display: 'flex',
        alignItems: 'center',
        gap: 0,
        background: 'var(--pixel-bg)',
        borderBottom: '2px solid var(--pixel-border)',
        padding: '0 4px',
        height: 28,
        fontFamily: "'FS Pixel Sans', monospace",
        fontSize: '18px',
        overflow: 'hidden',
      }}
    >
      {sessions.map((session) => {
        const isCurrent = session.port === currentPort
        const targetUrl = session.tunnelUrl || `http://localhost:${session.port}`
        return (
          <button
            key={session.pid}
            onClick={() => {
              if (!isCurrent) {
                window.location.href = targetUrl
              }
            }}
            style={{
              padding: '2px 10px',
              background: isCurrent ? 'var(--pixel-accent)' : 'transparent',
              color: isCurrent ? '#fff' : 'var(--pixel-text-dim)',
              border: 'none',
              borderRight: '2px solid var(--pixel-border)',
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
        )
      })}
    </div>
  )
}
