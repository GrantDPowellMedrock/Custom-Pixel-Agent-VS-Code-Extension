import { useState, useCallback, useRef, useMemo, useEffect } from 'react'
import { OfficeState } from './office/engine/officeState.js'
import { OfficeCanvas } from './office/components/OfficeCanvas.js'
import { ToolOverlay } from './office/components/ToolOverlay.js'
import { EditorToolbar } from './office/editor/EditorToolbar.js'
import { EditorState } from './office/editor/editorState.js'
import { EditTool } from './office/types.js'
import { isRotatable } from './office/layout/furnitureCatalog.js'
import { vscode } from './vscodeApi.js'
import { useExtensionMessages } from './hooks/useExtensionMessages.js'
import { PULSE_ANIMATION_DURATION_SEC } from './constants.js'
import { useEditorActions } from './hooks/useEditorActions.js'
import { useEditorKeyboard } from './hooks/useEditorKeyboard.js'
import { ZoomControls } from './components/ZoomControls.js'
import { BottomToolbar } from './components/BottomToolbar.js'
import { DebugView } from './components/DebugView.js'
import { AgentLabels } from './components/AgentLabels.js'
import { Minimap } from './components/Minimap.js'
import { ToastContainer } from './components/ToastContainer.js'
// RoomTabs removed — room management moved to BottomToolbar Agents menu
import { SessionPicker } from './components/SessionPicker.js'
import { useAlerts } from './hooks/useAlerts.js'
import { useActivityTimeline } from './hooks/useActivityTimeline.js'
import type { AmbianceSettings } from './office/types.js'

// Game state lives outside React — updated imperatively by message handlers
const officeStateRef = { current: null as OfficeState | null }
const editorState = new EditorState()

function getOfficeState(): OfficeState {
  if (!officeStateRef.current) {
    officeStateRef.current = new OfficeState()
  }
  return officeStateRef.current
}

const actionBarBtnStyle: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: '22px',
  background: 'var(--pixel-btn-bg)',
  color: 'var(--pixel-text-dim)',
  border: '2px solid transparent',
  borderRadius: 0,
  cursor: 'pointer',
}

const actionBarBtnDisabled: React.CSSProperties = {
  ...actionBarBtnStyle,
  opacity: 'var(--pixel-btn-disabled-opacity)',
  cursor: 'default',
}

function EditActionBar({ editor, editorState: es }: { editor: ReturnType<typeof useEditorActions>; editorState: EditorState }) {
  const [showResetConfirm, setShowResetConfirm] = useState(false)

  const undoDisabled = es.undoStack.length === 0
  const redoDisabled = es.redoStack.length === 0

  return (
    <div
      style={{
        position: 'absolute',
        top: 8,
        left: '50%',
        transform: 'translateX(-50%)',
        zIndex: 'var(--pixel-controls-z)',
        display: 'flex',
        gap: 4,
        alignItems: 'center',
        background: 'var(--pixel-bg)',
        border: '2px solid var(--pixel-border)',
        borderRadius: 0,
        padding: '4px 8px',
        boxShadow: 'var(--pixel-shadow)',
      }}
    >
      <button
        style={undoDisabled ? actionBarBtnDisabled : actionBarBtnStyle}
        onClick={undoDisabled ? undefined : editor.handleUndo}
        title="Undo (Ctrl+Z)"
      >
        Undo
      </button>
      <button
        style={redoDisabled ? actionBarBtnDisabled : actionBarBtnStyle}
        onClick={redoDisabled ? undefined : editor.handleRedo}
        title="Redo (Ctrl+Y)"
      >
        Redo
      </button>
      <button
        style={actionBarBtnStyle}
        onClick={editor.handleSave}
        title="Save layout"
      >
        Save
      </button>
      {!showResetConfirm ? (
        <button
          style={actionBarBtnStyle}
          onClick={() => setShowResetConfirm(true)}
          title="Reset to last saved layout"
        >
          Reset
        </button>
      ) : (
        <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          <span style={{ fontSize: '22px', color: 'var(--pixel-reset-text)' }}>Reset?</span>
          <button
            style={{ ...actionBarBtnStyle, background: 'var(--pixel-danger-bg)', color: '#fff' }}
            onClick={() => { setShowResetConfirm(false); editor.handleReset() }}
          >
            Yes
          </button>
          <button
            style={actionBarBtnStyle}
            onClick={() => setShowResetConfirm(false)}
          >
            No
          </button>
        </div>
      )}
    </div>
  )
}

function App() {
  const editor = useEditorActions(getOfficeState, editorState)

  const isEditDirty = useCallback(() => editor.isEditMode && editor.isDirty, [editor.isEditMode, editor.isDirty])

  const alerts = useAlerts()
  const timeline = useActivityTimeline()

  // Session picker height for offsetting overlays in browser mode
  const [sessionBarHeight, setSessionBarHeight] = useState(0)
  const [viewAllActive, setViewAllActive] = useState(false)
  const [uiHidden, setUiHidden] = useState(false)

  // Pin state — must be declared before useExtensionMessages which needs the callback
  const [pinnedNameIds, setPinnedNameIds] = useState<Set<number>>(new Set())
  const pinnedLoadedRef = useRef(false)
  const handleLoadPinnedIds = useCallback((ids: number[]) => {
    pinnedLoadedRef.current = true
    setPinnedNameIds(new Set(ids))
  }, [])
  const handleTogglePinName = useCallback((id: number) => {
    setPinnedNameIds(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])

  // Ambiance state
  const [ambianceSettings, setAmbianceSettings] = useState<AmbianceSettings>({ dayNightEnabled: false, weatherType: 'none' })
  const handleLoadAmbianceSettings = useCallback((settings: AmbianceSettings) => {
    setAmbianceSettings(settings)
  }, [])
  const handleAmbianceChange = useCallback((settings: AmbianceSettings) => {
    setAmbianceSettings(settings)
    vscode.postMessage({ type: 'saveAmbianceSettings', settings })
  }, [])

  // Minimap state — declared early so the load callback can reference setShowMinimap
  const [showMinimap, setShowMinimap] = useState(true)
  const handleLoadMinimapEnabled = useCallback((enabled: boolean) => {
    setShowMinimap(enabled)
  }, [])

  const { agents, selectedAgent, agentTools, agentStatuses, subagentTools, subagentCharacters, layoutReady, loadedAssets, labelTick, roomState } = useExtensionMessages(getOfficeState, editor.setLastSavedLayout, isEditDirty, alerts.fireAlert, alerts.setAlertSettings, handleLoadPinnedIds, handleLoadAmbianceSettings, handleLoadMinimapEnabled)

  // Auto-pin new agents: when agents list changes, pin any new agent IDs
  const prevAgentsRef = useRef<number[]>([])
  useEffect(() => {
    const prevSet = new Set(prevAgentsRef.current)
    const newIds = agents.filter(id => !prevSet.has(id))
    if (newIds.length > 0) {
      setPinnedNameIds(prev => {
        const next = new Set(prev)
        for (const id of newIds) next.add(id)
        return next
      })
    }
    prevAgentsRef.current = agents
  }, [agents])
  // Persist pinned IDs whenever they change (but skip before settings are loaded)
  useEffect(() => {
    if (!pinnedLoadedRef.current && pinnedNameIds.size === 0) return
    vscode.postMessage({ type: 'savePinnedAgents', pinnedIds: [...pinnedNameIds] })
  }, [pinnedNameIds])

  const [isDebugMode, setIsDebugMode] = useState(false)
  const handleToggleMinimap = useCallback(() => {
    setShowMinimap((prev) => {
      const next = !prev
      vscode.postMessage({ type: 'saveMinimapEnabled', enabled: next })
      return next
    })
  }, [])
  const handleMinimapPanChange = useCallback((x: number, y: number) => {
    editor.panRef.current = { x, y }
  }, [editor.panRef])

  const handleToggleDebugMode = useCallback(() => setIsDebugMode((prev) => !prev), [])

  const handleSelectAgent = useCallback((id: number) => {
    vscode.postMessage({ type: 'focusAgent', id })
  }, [])

  const containerRef = useRef<HTMLDivElement>(null)

  const [editorTickForKeyboard, setEditorTickForKeyboard] = useState(0)
  useEditorKeyboard(
    editor.isEditMode,
    editorState,
    editor.handleDeleteSelected,
    editor.handleRotateSelected,
    editor.handleToggleState,
    editor.handleUndo,
    editor.handleRedo,
    useCallback(() => setEditorTickForKeyboard((n) => n + 1), []),
    editor.handleToggleEditMode,
  )

  const handleCloseAgent = useCallback((id: number) => {
    vscode.postMessage({ type: 'closeAgent', id })
  }, [])

  const handleRefresh = useCallback(() => {
    vscode.postMessage({ type: 'refreshAgents' })
  }, [])

  const handleSwitchRoom = useCallback((roomId: string) => {
    vscode.postMessage({ type: 'switchRoom', roomId })
  }, [])
  const handleCreateRoom = useCallback(() => {
    vscode.postMessage({ type: 'createRoom', name: 'New Room' })
  }, [])
  const handleDeleteRoom = useCallback((roomId: string) => {
    vscode.postMessage({ type: 'deleteRoom', roomId })
  }, [])
  const handleRenameRoom = useCallback((roomId: string, name: string) => {
    vscode.postMessage({ type: 'renameRoom', roomId, name })
  }, [])

  const handleClick = useCallback((agentId: number) => {
    // If clicked agent is a sub-agent, focus the parent's terminal instead
    const os = getOfficeState()
    const meta = os.subagentMeta.get(agentId)
    const focusId = meta ? meta.parentAgentId : agentId
    vscode.postMessage({ type: 'focusAgent', id: focusId })
  }, [])

  const officeState = getOfficeState()

  // Build agent labels from officeState characters for Timeline/Stats
  // Format: "SOURCE | Name" to match AgentLabels/ToolOverlay display
  const agentLabels = useMemo(() => {
    const labels = new Map<number, string>()
    for (const ch of officeState.characters.values()) {
      if (ch.isSubagent) continue
      const name = ch.label || `Agent #${ch.id}`
      const label = ch.source ? `${ch.source} | ${name}` : name
      labels.set(ch.id, label)
    }
    return labels
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agents, timeline.tick, labelTick])

  // Build set of active agent names (lowercase) for ProfileModal highlighting
  const activeAgentNames = useMemo(() => {
    const names = new Set<string>()
    for (const ch of officeState.characters.values()) {
      if (ch.isSubagent) continue
      if (ch.label) names.add(ch.label.toLowerCase())
    }
    return names
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agents, timeline.tick, labelTick])

  // Force dependency on editorTickForKeyboard to propagate keyboard-triggered re-renders
  void editorTickForKeyboard

  // Show "Press R to rotate" hint when a rotatable item is selected or being placed
  const showRotateHint = editor.isEditMode && (() => {
    if (editorState.selectedFurnitureUid) {
      const item = officeState.getLayout().furniture.find((f) => f.uid === editorState.selectedFurnitureUid)
      if (item && isRotatable(item.type)) return true
    }
    if (editorState.activeTool === EditTool.FURNITURE_PLACE && isRotatable(editorState.selectedFurnitureType)) {
      return true
    }
    return false
  })()

  if (!layoutReady) {
    return (
      <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--vscode-foreground)' }}>
        Loading...
      </div>
    )
  }

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      <SessionPicker onHeightChange={setSessionBarHeight} onViewAllChange={setViewAllActive} />
      {!viewAllActive && <>
      <style>{`
        @keyframes pixel-agents-pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.3; }
        }
        .pixel-agents-pulse { animation: pixel-agents-pulse ${PULSE_ANIMATION_DURATION_SEC}s ease-in-out infinite; }
      `}</style>

      <OfficeCanvas
        officeState={officeState}
        onClick={handleClick}
        isEditMode={editor.isEditMode}
        editorState={editorState}
        onEditorTileAction={editor.handleEditorTileAction}
        onEditorEraseAction={editor.handleEditorEraseAction}
        onEditorSelectionChange={editor.handleEditorSelectionChange}
        onDeleteSelected={editor.handleDeleteSelected}
        onRotateSelected={editor.handleRotateSelected}
        onDragMove={editor.handleDragMove}
        editorTick={editor.editorTick}
        zoom={editor.zoom}
        onZoomChange={editor.handleZoomChange}
        panRef={editor.panRef}
        ambianceSettings={ambianceSettings}
      />

      {/* Vignette overlay */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--pixel-vignette)',
          pointerEvents: 'none',
          zIndex: 40,
        }}
      />

      {/* Toasts always visible */}
      <ToastContainer toasts={alerts.toasts} onDismiss={alerts.dismissToast} topOffset={sessionBarHeight} />

      {/* UI toggle button */}
      <button
        onClick={() => setUiHidden(h => !h)}
        title={uiHidden ? 'Show UI' : 'Hide UI'}
        style={{
          position: 'absolute',
          top: 10 + sessionBarHeight,
          right: 10,
          zIndex: 51,
          width: 28,
          height: 28,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'var(--pixel-bg)',
          border: '2px solid var(--pixel-border)',
          borderRadius: 0,
          color: 'var(--pixel-text-dim)',
          cursor: 'pointer',
          fontFamily: "'FS Pixel Sans', monospace",
          fontSize: '18px',
          padding: 0,
          boxShadow: 'var(--pixel-shadow)',
          opacity: uiHidden ? 0.6 : 1,
        }}
      >
        {uiHidden ? '\u25C0' : '\u25B6'}
      </button>

      {!uiHidden && <>
        <ZoomControls zoom={editor.zoom} onZoomChange={editor.handleZoomChange} topOffset={sessionBarHeight + 38} />

        <BottomToolbar
          isEditMode={editor.isEditMode}
          onOpenClaude={editor.handleOpenClaude}
          onToggleEditMode={editor.handleToggleEditMode}
          onRefresh={handleRefresh}
          isDebugMode={isDebugMode}
          onToggleDebugMode={handleToggleDebugMode}
          showMinimap={showMinimap}
          onToggleMinimap={handleToggleMinimap}
          alertSettings={alerts.alertSettings}
          onAlertSettingsChange={alerts.setAlertSettings}
          alertHistory={alerts.alertHistory}
          onClearAlertHistory={alerts.clearHistory}
          timelineEvents={timeline.events}
          timelineTick={timeline.tick}
          getAgentStats={timeline.getAgentStats}
          getAllStats={timeline.getAllStats}
          agentLabels={agentLabels}
          ambianceSettings={ambianceSettings}
          onAmbianceChange={handleAmbianceChange}
          activeAgentNames={activeAgentNames}
          rooms={roomState.rooms}
          activeRoomId={roomState.activeRoomId}
          agentRoomAssignments={roomState.agentRoomAssignments}
          onSwitchRoom={handleSwitchRoom}
          onCreateRoom={handleCreateRoom}
          onDeleteRoom={handleDeleteRoom}
          onRenameRoom={handleRenameRoom}
        />

        {editor.isEditMode && editor.isDirty && (
          <EditActionBar editor={editor} editorState={editorState} />
        )}

        {showRotateHint && (
          <div
            style={{
              position: 'absolute',
              top: 8,
              left: '50%',
              transform: editor.isDirty ? 'translateX(calc(-50% + 100px))' : 'translateX(-50%)',
              zIndex: 49,
              background: 'var(--pixel-hint-bg)',
              color: '#fff',
              fontSize: '20px',
              padding: '3px 8px',
              borderRadius: 0,
              border: '2px solid var(--pixel-accent)',
              boxShadow: 'var(--pixel-shadow)',
              pointerEvents: 'none',
              whiteSpace: 'nowrap',
            }}
          >
            Press <b>R</b> to rotate
          </div>
        )}

        {editor.isEditMode && (() => {
          // Compute selected furniture color from current layout
          const selUid = editorState.selectedFurnitureUid
          const selColor = selUid
            ? officeState.getLayout().furniture.find((f) => f.uid === selUid)?.color ?? null
            : null
          return (
            <EditorToolbar
              activeTool={editorState.activeTool}
              selectedTileType={editorState.selectedTileType}
              selectedFurnitureType={editorState.selectedFurnitureType}
              selectedFurnitureUid={selUid}
              selectedFurnitureColor={selColor}
              floorColor={editorState.floorColor}
              wallColor={editorState.wallColor}
              onToolChange={editor.handleToolChange}
              onTileTypeChange={editor.handleTileTypeChange}
              onFloorColorChange={editor.handleFloorColorChange}
              onWallColorChange={editor.handleWallColorChange}
              onSelectedFurnitureColorChange={editor.handleSelectedFurnitureColorChange}
              onFurnitureTypeChange={editor.handleFurnitureTypeChange}
              loadedAssets={loadedAssets}
            />
          )
        })()}

        <ToolOverlay
          officeState={officeState}
          agents={agents}
          agentTools={agentTools}
          subagentCharacters={subagentCharacters}
          containerRef={containerRef}
          zoom={editor.zoom}
          panRef={editor.panRef}
          onCloseAgent={handleCloseAgent}
          pinnedNameIds={pinnedNameIds}
          onTogglePinName={handleTogglePinName}
        />

        <Minimap
          officeState={officeState}
          zoom={editor.zoom}
          panRef={editor.panRef}
          containerRef={containerRef}
          onPanChange={handleMinimapPanChange}
          visible={showMinimap}
          onClose={handleToggleMinimap}
        />

        {isDebugMode && (
          <DebugView
            agents={agents}
            selectedAgent={selectedAgent}
            agentTools={agentTools}
            agentStatuses={agentStatuses}
            subagentTools={subagentTools}
            onSelectAgent={handleSelectAgent}
          />
        )}
      </>}

      <AgentLabels
        officeState={officeState}
        agents={agents}
        agentStatuses={agentStatuses}
        agentTools={agentTools}
        containerRef={containerRef}
        zoom={editor.zoom}
        panRef={editor.panRef}
        subagentCharacters={subagentCharacters}
        pinnedNameIds={pinnedNameIds}
      />
      </>}
    </div>
  )
}

export default App
