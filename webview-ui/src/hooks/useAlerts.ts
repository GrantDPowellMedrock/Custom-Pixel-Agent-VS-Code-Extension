import { useState, useCallback, useRef } from 'react'
import type {
  AlertSettings,
  AlertEventType,
  ToastNotification,
  AlertHistoryEntry,
} from '../office/types.js'
import { DEFAULT_ALERT_SETTINGS } from '../office/types.js'
import { playSoundPreset } from '../notificationSound.js'
import {
  TOAST_MAX_VISIBLE,
  ALERT_HISTORY_MAX_ENTRIES,
} from '../constants.js'

export interface UseAlertsReturn {
  alertSettings: AlertSettings
  setAlertSettings: (settings: AlertSettings) => void
  toasts: ToastNotification[]
  alertHistory: AlertHistoryEntry[]
  fireAlert: (eventType: AlertEventType, agentId: number, agentName: string, message: string) => void
  dismissToast: (toastId: string) => void
  clearHistory: () => void
}

let nextToastCounter = 0

export function useAlerts(): UseAlertsReturn {
  const [alertSettings, setAlertSettings] = useState<AlertSettings>(DEFAULT_ALERT_SETTINGS)
  const [toasts, setToasts] = useState<ToastNotification[]>([])
  const [alertHistory, setAlertHistory] = useState<AlertHistoryEntry[]>([])

  // Use ref for settings so fireAlert always has latest
  const settingsRef = useRef(alertSettings)
  settingsRef.current = alertSettings

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId))
  }, [])

  const fireAlert = useCallback((
    eventType: AlertEventType,
    agentId: number,
    agentName: string,
    message: string,
  ) => {
    const settings = settingsRef.current
    const config = settings.events[eventType]
    if (!config || !config.enabled) return

    const now = Date.now()

    // Add to history ring buffer
    const historyEntry: AlertHistoryEntry = {
      id: `history-${now}-${nextToastCounter++}`,
      eventType,
      agentId,
      agentName,
      message,
      timestamp: now,
    }
    setAlertHistory((prev) => {
      const next = [historyEntry, ...prev]
      if (next.length > ALERT_HISTORY_MAX_ENTRIES) {
        return next.slice(0, ALERT_HISTORY_MAX_ENTRIES)
      }
      return next
    })

    // Play sound
    if (config.sound && config.soundPreset) {
      playSoundPreset(config.soundPreset)
    }

    // Show toast
    if (config.toast) {
      const toast: ToastNotification = {
        id: `toast-${now}-${nextToastCounter++}`,
        eventType,
        agentId,
        agentName,
        message,
        timestamp: now,
        durationSec: config.durationSec,
        autoDismiss: config.autoDismiss,
      }
      setToasts((prev) => {
        const next = [...prev, toast]
        // Keep only max visible, dismiss oldest first
        if (next.length > TOAST_MAX_VISIBLE) {
          return next.slice(next.length - TOAST_MAX_VISIBLE)
        }
        return next
      })
    }

    // Bubble is handled by the existing officeState bubble system.
    // The caller (useExtensionMessages) decides whether to show a bubble
    // based on config.bubble, but that's managed at the call site since
    // bubble showing requires officeState access.
  }, [])

  const clearHistory = useCallback(() => {
    setAlertHistory([])
  }, [])

  return {
    alertSettings,
    setAlertSettings,
    toasts,
    alertHistory,
    fireAlert,
    dismissToast,
    clearHistory,
  }
}
