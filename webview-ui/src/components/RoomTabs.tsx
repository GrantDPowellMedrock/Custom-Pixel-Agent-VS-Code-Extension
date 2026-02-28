import { useState, useRef, useEffect } from 'react'

export interface RoomTab {
  id: string
  name: string
}

interface RoomTabsProps {
  rooms: RoomTab[]
  activeRoomId: string
  onSwitchRoom: (roomId: string) => void
  onCreateRoom: () => void
  onDeleteRoom: (roomId: string) => void
  onRenameRoom: (roomId: string, name: string) => void
}

const tabBase: React.CSSProperties = {
  padding: '4px 12px',
  fontSize: '20px',
  color: 'var(--pixel-text-dim)',
  background: 'var(--pixel-btn-bg)',
  border: '2px solid transparent',
  borderBottom: 'none',
  borderRadius: 0,
  cursor: 'pointer',
  display: 'flex',
  alignItems: 'center',
  gap: 6,
  whiteSpace: 'nowrap',
}

const tabActive: React.CSSProperties = {
  ...tabBase,
  background: 'var(--pixel-active-bg)',
  border: '2px solid var(--pixel-accent)',
  borderBottom: 'none',
  color: 'var(--pixel-text)',
}

export function RoomTabs({
  rooms,
  activeRoomId,
  onSwitchRoom,
  onCreateRoom,
  onDeleteRoom,
  onRenameRoom,
}: RoomTabsProps) {
  const [hovered, setHovered] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editValue, setEditValue] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (editingId) inputRef.current?.focus()
  }, [editingId])

  const handleRenameSubmit = (roomId: string) => {
    const trimmed = editValue.trim()
    if (trimmed && trimmed !== rooms.find(r => r.id === roomId)?.name) {
      onRenameRoom(roomId, trimmed)
    }
    setEditingId(null)
  }

  return (
    <div
      style={{
        position: 'absolute',
        top: 4,
        left: 10,
        zIndex: 'var(--pixel-controls-z)',
        display: 'flex',
        alignItems: 'flex-end',
        gap: 2,
        background: 'var(--pixel-bg)',
        border: '2px solid var(--pixel-border)',
        borderBottom: 'none',
        borderRadius: 0,
        padding: '2px 4px 0',
        boxShadow: 'var(--pixel-shadow)',
      }}
    >
      {rooms.map((room) => {
        const isActive = room.id === activeRoomId
        const isEditing = editingId === room.id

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
            onMouseEnter={() => setHovered(room.id)}
            onMouseLeave={() => setHovered(null)}
            style={
              isActive
                ? tabActive
                : {
                    ...tabBase,
                    background: hovered === room.id ? 'var(--pixel-btn-hover-bg)' : tabBase.background,
                  }
            }
          >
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
                  width: 80,
                  fontSize: '18px',
                  background: 'rgba(255,255,255,0.08)',
                  color: '#fff',
                  border: '1px solid var(--pixel-accent)',
                  borderRadius: 0,
                  padding: '0 4px',
                  outline: 'none',
                  fontFamily: 'inherit',
                }}
              />
            ) : (
              <span>{room.name}</span>
            )}
            {/* Delete button (not on the last room) */}
            {rooms.length > 1 && !isEditing && (
              <button
                onClick={(e) => {
                  e.stopPropagation()
                  onDeleteRoom(room.id)
                }}
                onMouseEnter={() => setHovered(`del-${room.id}`)}
                onMouseLeave={() => setHovered(room.id)}
                style={{
                  background: hovered === `del-${room.id}` ? 'rgba(200, 50, 50, 0.3)' : 'transparent',
                  border: 'none',
                  borderRadius: 0,
                  color: 'rgba(255,255,255,0.4)',
                  fontSize: '14px',
                  cursor: 'pointer',
                  padding: '0 2px',
                  lineHeight: 1,
                }}
              >
                X
              </button>
            )}
          </div>
        )
      })}
      {/* Add room button */}
      <button
        onClick={onCreateRoom}
        onMouseEnter={() => setHovered('add')}
        onMouseLeave={() => setHovered(null)}
        style={{
          ...tabBase,
          padding: '4px 8px',
          fontSize: '18px',
          background: hovered === 'add' ? 'var(--pixel-btn-hover-bg)' : tabBase.background,
        }}
        title="Add room"
      >
        +
      </button>
    </div>
  )
}
