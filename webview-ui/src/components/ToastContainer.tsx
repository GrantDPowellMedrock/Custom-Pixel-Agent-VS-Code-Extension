import { useState, useEffect, useCallback } from 'react'
import type { ToastNotification, AlertEventType } from '../office/types.js'
import { ALERT_EVENT_ICONS, ALERT_EVENT_COLORS } from '../office/types.js'
import {
  TOAST_WIDTH_PX,
  TOAST_GAP_PX,
  TOAST_MARGIN_RIGHT_PX,
  TOAST_MARGIN_BOTTOM_PX,
  TOAST_SLIDE_IN_MS,
  TOAST_FADE_OUT_MS,
} from '../constants.js'

interface ToastContainerProps {
  toasts: ToastNotification[]
  onDismiss: (id: string) => void
}

const containerStyle: React.CSSProperties = {
  position: 'absolute',
  bottom: TOAST_MARGIN_BOTTOM_PX,
  right: TOAST_MARGIN_RIGHT_PX,
  zIndex: 48,
  display: 'flex',
  flexDirection: 'column-reverse',
  gap: TOAST_GAP_PX,
  pointerEvents: 'none',
  width: TOAST_WIDTH_PX,
}

function toastBg(eventType: AlertEventType): string {
  const color = ALERT_EVENT_COLORS[eventType]
  return `${color}18`
}

function toastBorder(eventType: AlertEventType): string {
  const color = ALERT_EVENT_COLORS[eventType]
  return `2px solid ${color}66`
}

function ToastItem({ toast, onDismiss }: { toast: ToastNotification; onDismiss: (id: string) => void }) {
  const [phase, setPhase] = useState<'entering' | 'visible' | 'exiting'>('entering')

  // Slide-in effect
  useEffect(() => {
    const timer = setTimeout(() => setPhase('visible'), TOAST_SLIDE_IN_MS)
    return () => clearTimeout(timer)
  }, [])

  // Auto-dismiss countdown
  useEffect(() => {
    if (!toast.autoDismiss || toast.durationSec <= 0) return
    const timer = setTimeout(() => {
      setPhase('exiting')
      setTimeout(() => onDismiss(toast.id), TOAST_FADE_OUT_MS)
    }, toast.durationSec * 1000)
    return () => clearTimeout(timer)
  }, [toast.autoDismiss, toast.durationSec, toast.id, onDismiss])

  const handleClick = useCallback(() => {
    setPhase('exiting')
    setTimeout(() => onDismiss(toast.id), TOAST_FADE_OUT_MS)
  }, [toast.id, onDismiss])

  const color = ALERT_EVENT_COLORS[toast.eventType]
  const icon = ALERT_EVENT_ICONS[toast.eventType]

  return (
    <div
      onClick={handleClick}
      style={{
        pointerEvents: 'auto',
        cursor: 'pointer',
        background: phase === 'exiting' ? 'transparent' : toastBg(toast.eventType),
        border: toastBorder(toast.eventType),
        borderRadius: 0,
        padding: '6px 10px',
        boxShadow: '2px 2px 0px #0a0a14',
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        opacity: phase === 'entering' ? 0 : phase === 'exiting' ? 0 : 1,
        transform: phase === 'entering' ? 'translateX(100%)' : 'translateX(0)',
        transition: phase === 'entering'
          ? `opacity ${TOAST_SLIDE_IN_MS}ms ease-out, transform ${TOAST_SLIDE_IN_MS}ms ease-out`
          : `opacity ${TOAST_FADE_OUT_MS}ms ease-in`,
      }}
    >
      {/* Event icon badge */}
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 20,
          height: 20,
          background: `${color}33`,
          border: `1px solid ${color}66`,
          borderRadius: 0,
          color,
          fontSize: '14px',
          fontWeight: 'bold',
          flexShrink: 0,
          lineHeight: 1,
        }}
      >
        {icon}
      </span>

      {/* Text content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: '16px',
            color: 'rgba(255, 255, 255, 0.9)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          <span style={{ color, fontWeight: 'bold' }}>{toast.agentName}</span>
        </div>
        <div
          style={{
            fontSize: '14px',
            color: 'rgba(255, 255, 255, 0.6)',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {toast.message}
        </div>
      </div>
    </div>
  )
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null

  return (
    <div style={containerStyle}>
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  )
}
