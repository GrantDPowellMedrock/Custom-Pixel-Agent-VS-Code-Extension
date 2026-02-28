import { useState, useEffect } from 'react'
import { vscode } from '../vscodeApi.js'

interface AgentProfile {
  id: string
  name: string
  preferredPalette: number
  preferredHueShift: number
  preferredSeatId: string | null
  lifetimeStats: {
    totalActiveTime: number
    totalIdleTime: number
    totalTurns: number
    totalToolUses: Record<string, number>
    sessionsCount: number
    firstSeen: number
    lastSeen: number
  }
}

interface ProfileModalProps {
  isOpen: boolean
  onClose: () => void
  activeAgentNames: Set<string>
}

const PALETTE_COLORS = [
  '#4488CC', '#CC4444', '#44AA66', '#AA55CC', '#CCAA33', '#FF8844',
]

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  if (totalSec < 60) return `${totalSec}s`
  const min = Math.floor(totalSec / 60)
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  return `${hr}h ${min % 60}m`
}

function formatDate(ts: number): string {
  const d = new Date(ts)
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function ProfileModal({ isOpen, onClose, activeAgentNames }: ProfileModalProps) {
  const [profiles, setProfiles] = useState<AgentProfile[]>([])
  const [hovered, setHovered] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    vscode.postMessage({ type: 'requestProfiles' })

    const handler = (e: MessageEvent) => {
      if (e.data?.type === 'profilesLoaded') {
        setProfiles(e.data.profiles as AgentProfile[])
      }
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [isOpen])

  if (!isOpen) return null

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          background: 'rgba(0, 0, 0, 0.5)',
          zIndex: 49,
        }}
      />
      <div
        style={{
          position: 'fixed',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 50,
          background: 'var(--pixel-bg)',
          border: '2px solid var(--pixel-border)',
          borderRadius: 0,
          padding: '4px',
          boxShadow: 'var(--pixel-shadow)',
          minWidth: 320,
          maxWidth: 500,
          maxHeight: '80vh',
          overflow: 'auto',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '4px 10px',
            borderBottom: '1px solid var(--pixel-border)',
            marginBottom: '4px',
          }}
        >
          <span style={{ fontSize: '24px', color: 'rgba(255, 255, 255, 0.9)' }}>Agent Profiles</span>
          <button
            onClick={onClose}
            onMouseEnter={() => setHovered('close')}
            onMouseLeave={() => setHovered(null)}
            style={{
              background: hovered === 'close' ? 'rgba(255, 255, 255, 0.08)' : 'transparent',
              border: 'none',
              borderRadius: 0,
              color: 'rgba(255, 255, 255, 0.6)',
              fontSize: '24px',
              cursor: 'pointer',
              padding: '0 4px',
              lineHeight: 1,
            }}
          >
            X
          </button>
        </div>

        {profiles.length === 0 ? (
          <div style={{ padding: '12px 10px', fontSize: '22px', color: 'rgba(255, 255, 255, 0.5)', textAlign: 'center' }}>
            No profiles yet. Agents get profiles when named.
          </div>
        ) : (
          profiles.map((profile) => {
            const isActive = activeAgentNames.has(profile.name.toLowerCase())
            return (
              <div
                key={profile.id}
                style={{
                  padding: '6px 10px',
                  borderBottom: '1px solid rgba(255, 255, 255, 0.05)',
                  opacity: isActive ? 1 : 0.5,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                  {/* Palette swatch */}
                  <div
                    style={{
                      width: 12,
                      height: 12,
                      background: PALETTE_COLORS[profile.preferredPalette % PALETTE_COLORS.length],
                      border: '1px solid rgba(255, 255, 255, 0.3)',
                      filter: profile.preferredHueShift ? `hue-rotate(${profile.preferredHueShift}deg)` : undefined,
                    }}
                  />
                  <span style={{ fontSize: '22px', color: 'rgba(255, 255, 255, 0.9)', flex: 1 }}>
                    {profile.name}
                    {isActive && <span style={{ color: '#5ac88c', marginLeft: 6, fontSize: '18px' }}>active</span>}
                  </span>
                  <button
                    onClick={() => {
                      vscode.postMessage({ type: 'deleteProfile', profileId: profile.id })
                    }}
                    onMouseEnter={() => setHovered(`del-${profile.id}`)}
                    onMouseLeave={() => setHovered(null)}
                    style={{
                      background: hovered === `del-${profile.id}` ? 'rgba(200, 50, 50, 0.3)' : 'transparent',
                      border: 'none',
                      borderRadius: 0,
                      color: 'rgba(255, 255, 255, 0.4)',
                      fontSize: '18px',
                      cursor: 'pointer',
                      padding: '0 4px',
                    }}
                  >
                    X
                  </button>
                </div>
                <div style={{ fontSize: '18px', color: 'rgba(255, 255, 255, 0.4)', display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <span>{profile.lifetimeStats.sessionsCount} sessions</span>
                  <span>{profile.lifetimeStats.totalTurns} turns</span>
                  <span>{formatDuration(profile.lifetimeStats.totalActiveTime)}</span>
                  <span>since {formatDate(profile.lifetimeStats.firstSeen)}</span>
                </div>
              </div>
            )
          })
        )}
      </div>
    </>
  )
}
