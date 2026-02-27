import { useState, useEffect } from 'react'
import { vscode } from '../vscodeApi.js'

export interface AgentConsoleEntry {
  id: number
  source: 'VS' | 'T' | 'WSL' | null
  label: string | null
  jsonlFile: string
  projectDir: string
  isHeadless: boolean
  mtimeAge: string
  createdAge: string
  hasActiveTools: boolean
  isWaiting: boolean
  isError: boolean
  isVisible: boolean
}

export interface ConsoleData {
  agents: AgentConsoleEntry[]
  scannedDirs: string[]
  knownFileCount: number
  duplicates: Array<{ file: string; agentIds: number[] }>
}

interface ConsoleModalProps {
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

function statusText(agent: AgentConsoleEntry): { text: string; color: string } {
  if (agent.isError) return { text: 'ERROR', color: '#f38ba8' }
  if (agent.hasActiveTools) return { text: 'ACTIVE', color: '#a6e3a1' }
  if (agent.isWaiting) return { text: 'WAITING', color: '#cca700' }
  return { text: 'IDLE', color: '#888' }
}

const rowStyle: React.CSSProperties = {
  padding: '4px 10px',
  borderBottom: '1px solid rgba(255,255,255,0.06)',
  fontSize: '16px',
  color: '#999',
  fontFamily: 'monospace',
}

export function ConsoleModal({ isOpen, onClose }: ConsoleModalProps) {
  const [data, setData] = useState<ConsoleData | null>(null)
  const [hovered, setHovered] = useState<string | null>(null)

  useEffect(() => {
    if (!isOpen) return
    vscode.postMessage({ type: 'requestConsoleData' })
    const handler = (e: MessageEvent) => {
      if (e.data.type === 'consoleData') setData(e.data.data as ConsoleData)
    }
    window.addEventListener('message', handler)
    return () => window.removeEventListener('message', handler)
  }, [isOpen])

  useEffect(() => {
    if (!isOpen) return
    const timer = setInterval(() => {
      vscode.postMessage({ type: 'requestConsoleData' })
    }, 2000)
    return () => clearInterval(timer)
  }, [isOpen])

  if (!isOpen) return null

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
          minWidth: 500,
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
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Console</span>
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
          <div style={{ fontFamily: 'monospace' }}>
            {/* Summary */}
            <div style={{ ...rowStyle, color: '#a6e3a1', borderBottom: '1px solid var(--pixel-border)' }}>
              {data.agents.length} agents | {data.knownFileCount} tracked files | {data.scannedDirs.length} dirs
            </div>
            <div style={{ ...rowStyle, color: '#666', fontSize: '14px' }}>
              dirs: {data.scannedDirs.join(', ')}
            </div>

            {/* Duplicates warning */}
            {data.duplicates.length > 0 && (
              <div style={{
                ...rowStyle, color: '#f38ba8',
                background: 'rgba(243,139,168,0.08)',
              }}>
                WARN: {data.duplicates.length} duplicate(s) — {data.duplicates.map(d =>
                  `${d.file} (agents: ${d.agentIds.join(',')})`
                ).join('; ')}
              </div>
            )}

            {/* Agent list — diagnostic detail */}
            {data.agents.map((agent) => {
              const st = statusText(agent)
              return (
                <div key={agent.id} style={rowStyle}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <span style={{ color: '#666' }}>#{agent.id}</span>
                    <span style={{ color: sourceColor(agent.source), fontWeight: 'bold' }}>
                      {agent.source || '?'}
                    </span>
                    <span style={{ color: st.color }}>[{st.text}]</span>
                    <span style={{ color: agent.isVisible ? '#cdd6f4' : '#666' }}>
                      {agent.label || '(unnamed)'}
                    </span>
                    {!agent.isVisible && <span style={{ color: '#666' }}>[hidden]</span>}
                  </div>
                  <div style={{ color: '#555', fontSize: '14px', paddingLeft: 16 }}>
                    {agent.isHeadless ? 'headless' : 'terminal'} | file: {agent.mtimeAge} | created: {agent.createdAge} | {agent.jsonlFile}
                  </div>
                </div>
              )
            })}

            {data.agents.length === 0 && (
              <div style={{ ...rowStyle, color: '#666', textAlign: 'center' }}>
                No agents tracked.
              </div>
            )}
          </div>
        )}
      </div>
    </>
  )
}
