import { useState, useRef, useEffect } from 'react'

export interface RoomInfo {
  id: string
  name: string
}

interface RoomManagerModalProps {
  isOpen: boolean
  onClose: () => void
  rooms: RoomInfo[]
  activeRoomId: string
  onSwitchRoom: (roomId: string) => void
  onCreateRoom: () => void
  onDeleteRoom: (roomId: string) => void
  onRenameRoom: (roomId: string, name: string) => void
}

const rowBase: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  padding: '6px 10px',
  borderBottom: '1px solid rgba(255,255,255,0.06)',
  cursor: 'pointer',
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

export function RoomManagerModal({
  isOpen,
  onClose,
  rooms,
  activeRoomId,
  onSwitchRoom,
  onCreateRoom,
  onDeleteRoom,
  onRenameRoom,
}: RoomManagerModalProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingId) inputRef.current?.focus()
  }, [editingId])

  if (!isOpen) return null

  const handleRenameSubmit = (roomId: string) => {
    const trimmed = editValue.trim()
    if (trimmed && trimmed !== rooms.find(r => r.id === roomId)?.name) {
      onRenameRoom(roomId, trimmed)
    }
    setEditingId(null)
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
          minWidth: 350,
          maxWidth: '80vw',
          maxHeight: '80vh',
          overflow: 'auto',
        }}
      >
        {/* Header */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '4px 10px', borderBottom: '1px solid var(--pixel-border)', marginBottom: '4px',
        }}>
          <span style={{ fontSize: '24px', color: 'rgba(255,255,255,0.9)' }}>Rooms</span>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              onClick={onCreateRoom}
              onMouseEnter={() => setHovered('add')}
              onMouseLeave={() => setHovered(null)}
              style={{
                ...btnSmall,
                background: hovered === 'add'
                  ? 'var(--pixel-agent-hover-bg)'
                  : 'var(--pixel-agent-bg)',
                border: '2px solid var(--pixel-agent-border)',
                color: 'var(--pixel-agent-text)',
              }}
            >
              + Room
            </button>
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
        </div>

        {/* Room list */}
        <div>
          {rooms.map((room) => {
            const isActive = room.id === activeRoomId
            const isEditing = editingId === room.id
            const hoverKey = `room-${room.id}`

            return (
              <div
                key={room.id}
                onClick={() => {
                  if (!isEditing) onSwitchRoom(room.id)
                }}
                onDoubleClick={() => {
                  setEditingId(room.id)
                  setEditValue(room.name)
                }}
                onMouseEnter={() => setHovered(hoverKey)}
                onMouseLeave={() => setHovered(null)}
                style={{
                  ...rowBase,
                  background: isActive
                    ? 'var(--pixel-active-bg)'
                    : hovered === hoverKey ? 'rgba(255,255,255,0.03)' : 'transparent',
                  border: isActive ? '2px solid var(--pixel-accent)' : '2px solid transparent',
                }}
              >
                {/* Active indicator */}
                <span style={{
                  width: 8, height: 8,
                  borderRadius: '50%',
                  background: isActive ? 'var(--pixel-accent)' : 'transparent',
                  flexShrink: 0,
                }} />

                {/* Room name (editable on double-click) */}
                <div style={{ flex: 1, minWidth: 0 }}>
                  {isEditing ? (
                    <input
                      ref={inputRef}
                      value={editValue}
                      onChange={(e) => setEditValue(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleRenameSubmit(room.id)
                        if (e.key === 'Escape') setEditingId(null)
                      }}
                      onBlur={() => handleRenameSubmit(room.id)}
                      onClick={(e) => e.stopPropagation()}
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
                    <span style={{
                      fontSize: '20px',
                      color: isActive ? 'rgba(255,255,255,0.95)' : 'rgba(255,255,255,0.7)',
                    }}>
                      {room.name}
                    </span>
                  )}
                </div>

                {/* Delete button (disabled on last room) */}
                {rooms.length > 1 && !isEditing && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation()
                      onDeleteRoom(room.id)
                    }}
                    onMouseEnter={() => setHovered(`del-${room.id}`)}
                    onMouseLeave={() => setHovered(hoverKey)}
                    style={{
                      ...btnSmall,
                      fontSize: '16px',
                      color: hovered === `del-${room.id}` ? '#f38ba8' : '#888',
                      background: hovered === `del-${room.id}` ? 'rgba(243,139,168,0.1)' : 'transparent',
                      border: 'none',
                    }}
                    title="Delete room"
                  >
                    Delete
                  </button>
                )}
              </div>
            )
          })}
        </div>

        {/* Footer hint */}
        <div style={{
          padding: '6px 10px',
          fontSize: '16px',
          color: '#555',
          borderTop: '1px solid var(--pixel-border)',
          marginTop: 4,
        }}>
          Click to switch room. Double-click to rename.
        </div>
      </div>
    </>
  )
}
