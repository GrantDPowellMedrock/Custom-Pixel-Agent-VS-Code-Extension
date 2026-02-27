import { useState, useEffect, useRef } from 'react'
import { vscode } from '../vscodeApi.js'
import type { AgentConsoleEntry, ConsoleData } from './ConsoleModal.js'

interface AgentManagerModalProps {
  isOpen: boolean
  onClose: () => void
}

function sourceColor(source: string | null): string {
  switch (source) {
    case 'VS': return '#89b4fa'
    case 'T': return '#a6e3a1'
    case 'WSL': return '#fab387'
    default: return '#888'
  }
}

function statusBadge(agent: AgentConsoleEntry): { text: string; color: string; bg: string } {
  if (agent.isError) return { text: 'ERROR', color: '#f38ba8', bg: 'rgba(243,139,168,0.15)' }
  if (agent.hasActiveTools) return { text: 'ACTIVE', color: '#a6e3a1', bg: 'rgba(166,227,161,0.15)' }
  if (agent.isWaiting) return { text: 'WAITING', color: '#cca700', bg: 'rgba(204,167,0,0.15)' }
  return { text: 'IDLE', color: '#888', bg: 'rgba(136,136,136,0.1)' }
}

const rowBase: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 10px',
  borderBottom: '1px solid rgba(255,255,255,0.06)',
}

const btnSmall: React.CSSProperties = {
  padding: '2px 8px',
  fontSize: '18px',
  background: 'var(--pixel-btn-bg)',
  color: 'var(--pixel-text)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
}

export function AgentManagerModal({ isOpen, onClose }: AgentManagerModalProps) {
  const [data, setData] = useState<ConsoleData | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editValue, setEditValue] = useState('')
  const [hovered, setHovered] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!isOpen) { setEditingId(null); return }
    vscode.postMessage({ type: 'requestConsoleData' })
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'consoleData') setData(e.data.data as ConsoleData)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [isOpen])

  // Auto-refresh every 2s, but PAUSE while editing to prevent input blur
  useEffect(() => {
    if (!isOpen || editingId !== null) return
    const timer = setInterval(() => {
      vscode.postMessage({ type: 'requestConsoleData' })
    }, 2000)
    return () => clearInterval(timer)
  }, [isOpen, editingId])

  useEffect(() => {
    if (editingId !== null) inputRef.current?.focus()
  }, [editingId])

  if (!isOpen) return null

  const handleRename = (id: number) => {
    const trimmed = editValue.trim()
    if (trimmed) {
      vscode.postMessage({ type: 'renameAgent', id, label: trimmed })
      // Optimistically update local data so the name shows immediately
      if (data) {
        setData({
          ...data,
          agents: data.agents.map(a => a.id === id ? { ...a, label: trimmed } : a),
        })
      }
    }
    setEditingId(null)
  }

  const handleToggleVisibility = (id: number, currentlyVisible: boolean) => {
    vscode.postMessage({ type: 'toggleAgentVisibility', id, visible: !currentlyVisible })
    // Optimistically update
    if (data) {
      setData({
        ...data,
        agents: data.agents.map(a => a.id === id ? { ...a, isVisible: !currentlyVisible } : a),
      })
    }
  }

  const handleRemove = (id: number) => {
    vscode.postMessage({ type: 'removeAgentFromConsole', id })
  }

  return (
    <>
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          top: 0, left: 0, width: '100%', height: '100%',
          background: 'rgba(0, 0, 0, 0.5)',
          zIndex: 49,
        }}
      />
      <div
        style={{
          position: 'fixed',
          top: '50%', left: '50%',
          transform: 'translate(-50%, -50%)',
          zIndex: 50,
          background: 'var(--pixel-bg)',
          border: '2px solid var(--pixel-border)',
          borderRadius: 0,
          padding: '4px',
          boxShadow: 'var(--pixel-shadow)',
          minWidth: 400,
          maxWidth: '90vw',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '4px 10px', borderBottom: '1px solid var(--pixel-border)', marginBottom: '4px',
        }}>
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Agents</span>
          <button
            onClick={onClose}
            onMouseEnter={() => setHovered('close')}
            onMouseLeave={() => setHovered(null)}
            style={{
              background: hovered === 'close' ? 'rgba(255,255,255,0.08)' : 'transparent',
              border: 'none', borderRadius: 0,
              color: 'rgba(255,255,255,0.6)', fontSize: '24px',
              cursor: 'pointer', padding: '0 4px', lineHeight: 1,
            }}
          >
            X
          </button>
        </div>

        {!data ? (
          <div style={{ padding: '10px', fontSize: '20px', color: '#888' }}>Loading...</div>
        ) : (
          <div>
            {data.agents.length === 0 ? (
              <div style={{ padding: '16px 10px', fontSize: '20px', color: '#666', textAlign: 'center' }}>
                No agents tracked. Use Refresh to scan.
              </div>
            ) : data.agents.map((agent) => {
              const st = statusBadge(agent)
              const isEditing = editingId === agent.id
              const hoverKey = `row-${agent.id}`
              const isVisible = agent.isVisible !== false

              return (
                <div
                  key={agent.id}
                  style={{
                    ...rowBase,
                    opacity: isVisible ? 1 : 0.45,
                    background: hovered === hoverKey ? 'rgba(255,255,255,0.03)' : 'transparent',
                  }}
                  onMouseEnter={() => setHovered(hoverKey)}
                  onMouseLeave={() => setHovered(null)}
                >
                  {/* Visibility checkbox */}
                  <input
                    type="checkbox"
                    checked={isVisible}
                    onChange={() => handleToggleVisibility(agent.id, isVisible)}
                    title={isVisible ? 'Hide from office' : 'Show in office'}
                    style={{
                      width: 18, height: 18,
                      cursor: 'pointer',
                      accentColor: 'var(--pixel-accent)',
                    }}
                  />

                  {/* Source pill */}
                  <span style={{
                    fontSize: '16px', fontWeight: 'bold',
                    color: sourceColor(agent.source),
                    background: `${sourceColor(agent.source)}20`,
                    padding: '1px 6px', minWidth: 28, textAlign: 'center',
                  }}>
                    {agent.source || '?'}
                  </span>

                  {/* Name (editable) */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    {isEditing ? (
                      <input
                        ref={inputRef}
                        value={editValue}
                        onChange={(e) => setEditValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleRename(agent.id)
                          if (e.key === 'Escape') setEditingId(null)
                        }}
                        onBlur={() => handleRename(agent.id)}
                        style={{
                          width: '100%',
                          fontSize: '20px',
                          background: 'rgba(255,255,255,0.08)',
                          color: '#fff',
                          border: '1px solid var(--pixel-accent)',
                          borderRadius: 0,
                          padding: '1px 4px',
                          outline: 'none',
                          fontFamily: 'inherit',
                        }}
                      />
                    ) : (
                      <div
                        style={{
                          fontSize: '20px',
                          color: agent.label ? 'rgba(255,255,255,0.9)' : '#666',
                          overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                          cursor: 'pointer',
                        }}
                        onClick={() => { setEditingId(agent.id); setEditValue(agent.label || '') }}
                        title="Click to rename"
                      >
                        {agent.label || '(unnamed)'}
                      </div>
                    )}
                    <div style={{ fontSize: '16px', color: '#555' }}>
                      {agent.isHeadless ? 'headless' : 'terminal'}
                    </div>
                  </div>

                  {/* Status badge */}
                  <span style={{
                    fontSize: '16px', padding: '1px 6px',
                    color: st.color, background: st.bg,
                  }}>
                    {st.text}
                  </span>

                  {/* Remove */}
                  <button
                    onClick={() => handleRemove(agent.id)}
                    onMouseEnter={() => setHovered(`kill-${agent.id}`)}
                    onMouseLeave={() => setHovered(hoverKey)}
                    style={{
                      ...btnSmall,
                      fontSize: '16px',
                      color: hovered === `kill-${agent.id}` ? '#f38ba8' : '#888',
                      background: hovered === `kill-${agent.id}` ? 'rgba(243,139,168,0.1)' : 'transparent',
                      border: 'none',
                    }}
                    title="Remove agent"
                  >
                    Remove
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
