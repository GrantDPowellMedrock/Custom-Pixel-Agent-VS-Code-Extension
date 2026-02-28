import { useState, useCallback } from 'react'
import type { AlertSettings, AlertEventType, AlertEventConfig } from '../office/types.js'
import {
  AlertEventType as AET,
  ALERT_EVENT_LABELS,
  ALERT_EVENT_COLORS,
  DEFAULT_ALERT_SETTINGS,
} from '../office/types.js'
import { SOUND_PRESETS } from '../notificationSound.js'
import { TOAST_MIN_DURATION_SEC, TOAST_MAX_DURATION_SEC } from '../constants.js'
import { vscode } from '../vscodeApi.js'

interface AlertSettingsModalProps {
  isOpen: boolean
  onClose: () => void
  settings: AlertSettings
  onSettingsChange: (settings: AlertSettings) => void
}

const ALL_EVENT_TYPES: AlertEventType[] = [
  AET.PERMISSION_NEEDED,
  AET.TURN_COMPLETE,
  AET.AGENT_ERROR,
  AET.SUBAGENT_SPAWNED,
  AET.SUBAGENT_COMPLETED,
  AET.AGENT_CREATED,
  AET.AGENT_REMOVED,
]

const SOUND_PRESET_KEYS = Object.keys(SOUND_PRESETS)

const thStyle: React.CSSProperties = {
  padding: '4px 8px',
  fontSize: '14px',
  color: 'rgba(255, 255, 255, 0.5)',
  fontWeight: 'normal',
  textAlign: 'center',
  borderBottom: '1px solid var(--pixel-border)',
}

const tdStyle: React.CSSProperties = {
  padding: '4px 8px',
  fontSize: '16px',
  textAlign: 'center',
  borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
}

const checkboxStyle: React.CSSProperties = {
  width: 14,
  height: 14,
  border: '2px solid rgba(255, 255, 255, 0.5)',
  borderRadius: 0,
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  fontSize: '12px',
  lineHeight: 1,
  color: '#fff',
  cursor: 'pointer',
  flexShrink: 0,
}

function Checkbox({ checked, onChange }: { checked: boolean; onChange: () => void }) {
  return (
    <span
      onClick={onChange}
      style={{
        ...checkboxStyle,
        background: checked ? 'rgba(90, 140, 255, 0.8)' : 'transparent',
      }}
    >
      {checked ? 'X' : ''}
    </span>
  )
}

export function AlertSettingsModal({ isOpen, onClose, settings, onSettingsChange }: AlertSettingsModalProps) {
  const [hovered, setHovered] = useState<string | null>(null)

  const updateEventConfig = useCallback((eventType: AlertEventType, partial: Partial<AlertEventConfig>) => {
    const updated: AlertSettings = {
      ...settings,
      events: {
        ...settings.events,
        [eventType]: { ...settings.events[eventType], ...partial },
      },
    }
    onSettingsChange(updated)
    vscode.postMessage({ type: 'saveAlertSettings', settings: updated })
  }, [settings, onSettingsChange])

  const handleReset = useCallback(() => {
    onSettingsChange(DEFAULT_ALERT_SETTINGS)
    vscode.postMessage({ type: 'saveAlertSettings', settings: DEFAULT_ALERT_SETTINGS })
  }, [onSettingsChange])

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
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
      {/* Modal */}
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
          minWidth: 600,
          maxWidth: '90vw',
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
          <span style={{ fontSize: '24px', color: 'rgba(255, 255, 255, 0.9)' }}>Alert Settings</span>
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

        {/* Settings table */}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontFamily: 'inherit' }}>
          <thead>
            <tr>
              <th style={{ ...thStyle, textAlign: 'left' }}>Event</th>
              <th style={thStyle}>On</th>
              <th style={thStyle}>Bubble</th>
              <th style={thStyle}>Toast</th>
              <th style={thStyle}>Sound</th>
              <th style={{ ...thStyle, minWidth: 80 }}>Preset</th>
              <th style={{ ...thStyle, minWidth: 100 }}>Duration</th>
              <th style={thStyle}>Auto</th>
            </tr>
          </thead>
          <tbody>
            {ALL_EVENT_TYPES.map((eventType) => {
              const config = settings.events[eventType]
              const color = ALERT_EVENT_COLORS[eventType]
              const label = ALERT_EVENT_LABELS[eventType]
              const dimmed = !config.enabled

              return (
                <tr
                  key={eventType}
                  style={{ opacity: dimmed ? 0.4 : 1 }}
                >
                  <td style={{ ...tdStyle, textAlign: 'left' }}>
                    <span style={{ color }}>{label}</span>
                  </td>
                  <td style={tdStyle}>
                    <Checkbox
                      checked={config.enabled}
                      onChange={() => updateEventConfig(eventType, { enabled: !config.enabled })}
                    />
                  </td>
                  <td style={tdStyle}>
                    <Checkbox
                      checked={config.bubble}
                      onChange={() => updateEventConfig(eventType, { bubble: !config.bubble })}
                    />
                  </td>
                  <td style={tdStyle}>
                    <Checkbox
                      checked={config.toast}
                      onChange={() => updateEventConfig(eventType, { toast: !config.toast })}
                    />
                  </td>
                  <td style={tdStyle}>
                    <Checkbox
                      checked={config.sound}
                      onChange={() => updateEventConfig(eventType, { sound: !config.sound })}
                    />
                  </td>
                  <td style={tdStyle}>
                    <select
                      value={config.soundPreset}
                      onChange={(e) => updateEventConfig(eventType, { soundPreset: e.target.value })}
                      style={{
                        background: 'var(--pixel-btn-bg)',
                        color: 'var(--pixel-text)',
                        border: '1px solid var(--pixel-border)',
                        borderRadius: 0,
                        fontSize: '14px',
                        padding: '2px 4px',
                        cursor: 'pointer',
                      }}
                    >
                      {SOUND_PRESET_KEYS.map((key) => (
                        <option key={key} value={key}>
                          {SOUND_PRESETS[key].label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td style={tdStyle}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <input
                        type="range"
                        min={TOAST_MIN_DURATION_SEC}
                        max={TOAST_MAX_DURATION_SEC}
                        value={config.durationSec || TOAST_MIN_DURATION_SEC}
                        onChange={(e) => updateEventConfig(eventType, { durationSec: Number(e.target.value) })}
                        style={{ width: 60, cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.5)', minWidth: 24 }}>
                        {config.durationSec === 0 ? '--' : `${config.durationSec}s`}
                      </span>
                    </div>
                  </td>
                  <td style={tdStyle}>
                    <Checkbox
                      checked={config.autoDismiss}
                      onChange={() => updateEventConfig(eventType, { autoDismiss: !config.autoDismiss })}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>

        {/* Reset button */}
        <div style={{ padding: '8px 10px', display: 'flex', justifyContent: 'flex-end' }}>
          <button
            onClick={handleReset}
            onMouseEnter={() => setHovered('reset')}
            onMouseLeave={() => setHovered(null)}
            style={{
              padding: '4px 12px',
              fontSize: '18px',
              color: 'var(--pixel-text)',
              background: hovered === 'reset' ? 'var(--pixel-btn-hover-bg)' : 'var(--pixel-btn-bg)',
              border: '2px solid var(--pixel-border)',
              borderRadius: 0,
              cursor: 'pointer',
            }}
          >
            Reset to Defaults
          </button>
        </div>
      </div>
    </>
  )
}
