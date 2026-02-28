# Pixel Agents v2 — Feature Plan

## Current State (v1.2.1)

The extension is a fully functional pixel art office where Claude Code agents appear as animated characters. Core systems in place:
- Agent detection (terminal-backed + headless) with JSONL file watching
- Character FSM (idle/walk/type) with tool-based animation (typing vs reading)
- Layout editor (floor/wall/furniture paint, undo/redo, grid expansion up to 64×64)
- Speech bubbles (permission "..." amber, waiting checkmark green)
- Sound notifications (E5→E6 two-note chime on turn completion)
- Sub-agent support (negative IDs, parent palette inheritance, Task tool tracking)
- Project-aware agent grouping (segment-based path matching across WSL/Windows/VS Code encodings)
- Agent Manager with group checkboxes, visibility toggle, inline rename
- Hover-to-show names with pushpin pinning (pinned names at 60% opacity)

---

## Feature 1: Customizable Alert System

### What
Replace the hardcoded bubble/sound behavior with a user-configurable alert system. Users pick which events trigger alerts, how they display, how long they last, and whether they auto-dismiss.

### Alert Event Types

| Event | Current Behavior | Default v2 |
|-------|-----------------|------------|
| Permission needed | Amber bubble, stays until cleared | Bubble + toast + sound |
| Turn complete (waiting) | Green bubble, 2s fade, chime | Bubble + sound |
| Agent idle for N seconds | No alert | Toast only (after 30s) |
| Agent error | No alert | Toast + sound |
| Sub-agent spawned | No alert | Toast only |
| Sub-agent completed | No alert | Toast only |
| Agent created | Matrix spawn effect only | Toast only |
| Agent removed | Matrix despawn effect only | Toast only |

### Per-Alert Settings

Each event type gets these controls:
- **Enable/disable** — master toggle for the event
- **Bubble** — show speech bubble above character (on/off)
- **Toast** — show slide-in notification at bottom of office (on/off)
- **Sound** — play audio chime (on/off, sound preset selection)
- **Duration** — how long the alert persists (seconds, or "until dismissed")
- **Auto-dismiss** — whether alert disappears after duration or stays until clicked

### Sound Presets

Expand beyond the single E5→E6 chime:
- **Chime** (current) — ascending E5→E6 two-note
- **Ding** — single C6 bell
- **Alert** — descending E6→E5 (reverse of chime, for errors/warnings)
- **Click** — short percussive tick
- **None** — silent

Each preset uses Web Audio API oscillators (no audio files needed). Parameters stored in a `SOUND_PRESETS` map in `notificationSound.ts`.

### Toast Notification System

New component `ToastContainer.tsx` — renders slide-in notifications at the bottom-right of the office canvas:
- Pixel art styled (sharp corners, `--pixel-bg`, `--pixel-border`)
- Shows: event icon + agent name + message text
- Stacks vertically (max 4 visible, oldest dismissed first)
- Slide-in animation (right to left, 200ms)
- Fade-out on dismiss (300ms)
- Click to dismiss early
- Each toast carries: `{ eventType, agentId, agentName, message, timestamp }`

### Alert History Panel

New tab in Console modal — scrollable timeline of recent alerts:
- Ring buffer of last 100 alert events (in-memory, not persisted)
- Each entry: timestamp + event type badge + agent name + message
- Color-coded by event type (amber for permission, green for completion, red for error, gray for info)
- Filter checkboxes by event type
- "Clear" button to empty history

### Settings UI

New "Alerts" section in Settings modal (or separate Alerts modal from bottom toolbar):
- Table of event types with toggle columns (bubble/toast/sound/duration)
- Sound preset dropdown per event
- Duration slider (1s–60s, or "persistent")
- Auto-dismiss checkbox
- "Reset to defaults" button
- Settings persisted in extension `globalState` key `pixel-agents.alertSettings`

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/constants.ts` | Add alert timing constants, toast dimensions, sound preset params |
| `webview-ui/src/notificationSound.ts` | Add `SOUND_PRESETS` map, `playSoundPreset(name)` function |
| `webview-ui/src/office/types.ts` | Add `AlertEvent` interface, `AlertSettings` interface, new bubble types |
| `webview-ui/src/components/ToastContainer.tsx` | **New** — toast notification renderer |
| `webview-ui/src/components/AlertSettingsModal.tsx` | **New** — alert configuration UI |
| `webview-ui/src/hooks/useAlerts.ts` | **New** — alert state management, event routing, history buffer |
| `webview-ui/src/hooks/useExtensionMessages.ts` | Fire alert events on agent status changes |
| `webview-ui/src/App.tsx` | Wire `useAlerts` hook, render `ToastContainer` |
| `webview-ui/src/components/BottomToolbar.tsx` | Add "Alerts" button (or integrate into Settings) |
| `webview-ui/src/components/ConsoleModal.tsx` | Add "Alert History" tab |
| `src/constants.ts` | Add `GLOBAL_KEY_ALERT_SETTINGS` persistence key |
| `src/PixelAgentsViewProvider.ts` | Persist/load alert settings, send in `settingsLoaded` |

### New Message Types

| Direction | Type | Payload |
|-----------|------|---------|
| Ext → Web | `settingsLoaded` | Add `alertSettings: AlertSettings` |
| Web → Ext | `saveAlertSettings` | `{ settings: AlertSettings }` |

---

## Feature 2: Agent Emotes / Reactions

### What
Characters express emotions via small animated sprites above their heads, triggered by game events. Emotes are separate from speech bubbles — they stack above the bubble position and auto-dismiss.

### Emote Types

| Emote | Trigger | Sprite | Duration |
|-------|---------|--------|----------|
| Celebration | Turn completed successfully (waiting status) | Confetti burst / star sparkle | 2s |
| Confusion | Permission needed (7s+ no response) | Spinning question mark | Stays until permission cleared |
| Frustration | Tool error / repeated failures | Small anger cloud / sweat drop | 3s |
| Lightbulb | Agent becomes active after idle | Light bulb above head | 1.5s |
| Coffee | Idle agent walks to cooler/coffee machine | Coffee cup steam | While at cooler |
| Typing fury | Bash/Write tool running for 10s+ | Speed lines / keyboard sparks | While tool active |
| Reading | Read/Grep running for 5s+ | Small floating book | While tool active |
| Sleep | Idle for 60s+ at seat | Zzz floating letters | Until agent becomes active |
| Wave | Agent created (spawn) | Hand wave | 2s after spawn |
| High-five | Sub-agent completes Task | Two hands clapping | 2s |

### Emote Rendering

Emotes render as small pixel art sprites (8×8 or 10×10) above the character, offset above any active bubble. Multi-frame animation (2-4 frames, cycling at 200ms per frame).

**Positioning stack** (bottom to top):
1. Character sprite (16×24 at bottom-center anchor)
2. Speech bubble (11×13, offset by `BUBBLE_VERTICAL_OFFSET_PX`)
3. Emote sprite (8×8, offset above bubble or above character if no bubble)

### Emote Data Structure

```typescript
// In office/types.ts
interface EmoteState {
  type: EmoteType          // 'celebration' | 'confusion' | 'frustration' | etc.
  timer: number            // countdown to auto-dismiss (0 = persistent until cleared)
  frame: number            // current animation frame
  frameTimer: number       // time accumulator for frame cycling
}

// On Character interface
emote: EmoteState | null
```

### Emote Sprites

New file `webview-ui/src/office/sprites/emoteSprites.ts`:
- Each emote is a hand-drawn pixel art sprite (8×8 or 10×10)
- 2-4 frame arrays for animation
- Colors match the existing pixel art palette (amber, green, blue, white)
- Sprites defined as `SpriteData` arrays (same format as bubble sprites)

### Emote Triggers

Emotes are triggered from `useExtensionMessages.ts` and `officeState.ts`:

| Hook Location | Event | Emote |
|--------------|-------|-------|
| `agentStatus: 'waiting'` | Turn complete | `celebration` |
| `agentToolPermission` | Permission bubble shown | `confusion` (after 7s delay) |
| `agentStatus: 'active'` after idle | Agent wakes up | `lightbulb` |
| `agentCreated` | New agent spawned | `wave` (after matrix effect) |
| `subagentClear` | Sub-agent completed | `high-five` on parent |
| `officeState.update()` | Idle 60s+ at seat | `sleep` |
| `officeState.update()` | Bash/Write tool 10s+ | `typing-fury` |
| `officeState.update()` | Read/Grep tool 5s+ | `reading` |

### Emote Settings

In the Alert Settings modal, add an "Emotes" section:
- Master enable/disable for all emotes
- Per-emote enable/disable toggles
- Emote duration multiplier (0.5x–2x)
- Persisted alongside alert settings

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/office/sprites/emoteSprites.ts` | **New** — all emote sprite definitions (pixel art arrays) |
| `webview-ui/src/office/types.ts` | Add `EmoteState`, `EmoteType`, emote field on `Character` |
| `webview-ui/src/constants.ts` | Add emote timing constants, frame durations, position offsets |
| `webview-ui/src/office/engine/officeState.ts` | Add `showEmote()`, `clearEmote()`, emote timer logic in `update()` |
| `webview-ui/src/office/engine/renderer.ts` | Add `renderEmotes()` function, call after `renderBubbles()` |
| `webview-ui/src/hooks/useExtensionMessages.ts` | Trigger emotes on relevant events |
| `webview-ui/src/components/AlertSettingsModal.tsx` | Add emote toggles section |

---

## Feature 3: Agent Activity Timeline / History

### What
A timeline view showing what each agent has been doing over time — active/idle/waiting states, tool usage, permission waits, turn boundaries.

### Data Accumulation

New `webview-ui/src/hooks/useActivityTimeline.ts`:
- Listens to the same messages as `useExtensionMessages.ts`
- Accumulates `TimelineEvent[]` per agent (ring buffer, last 500 events per agent)
- Event types: `tool-start`, `tool-done`, `status-change`, `permission`, `turn-complete`, `sub-agent-spawn`, `sub-agent-complete`
- Each event: `{ type, agentId, timestamp, toolName?, duration?, details? }`

### Timeline UI

New component `webview-ui/src/components/TimelineModal.tsx`:
- Horizontal timeline bars per agent (one row per agent)
- Color-coded segments:
  - Green = active (tool running)
  - Blue = typing (between tools, thinking)
  - Amber = permission wait
  - Gray = idle
  - Red = error
- Hover over segment shows tooltip: tool name, duration, status
- Time axis at bottom (auto-scales: last 5min / 15min / 1hr / all)
- Turn boundaries shown as vertical tick marks
- Zoom in/out on time axis

### Access Point

New "Timeline" button in bottom toolbar, opens `TimelineModal`.

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/hooks/useActivityTimeline.ts` | **New** — event accumulation hook |
| `webview-ui/src/components/TimelineModal.tsx` | **New** — timeline visualization |
| `webview-ui/src/App.tsx` | Wire timeline hook |
| `webview-ui/src/components/BottomToolbar.tsx` | Add "Timeline" button |
| `webview-ui/src/constants.ts` | Timeline buffer sizes, time scale constants |

---

## Feature 4: Agent Statistics Dashboard

### What
Aggregate stats per agent displayed in a modal — total tools used, active/idle time, permission waits, turn counts.

### Stats Tracked

Per agent:
- **Tool usage counts** by type (Read: 45, Write: 12, Bash: 30, etc.)
- **Total active time** vs **total idle time** (percentage bar)
- **Turn count** (completed turns)
- **Average turn duration** (seconds)
- **Permission wait count** and **total permission wait time**
- **Sub-agent spawn count**
- **Longest tool run** (tool name + duration)
- **Session start time** and **total session duration**

### Stats UI

New component `webview-ui/src/components/StatsModal.tsx`:
- Agent selector dropdown (or tabs per agent, "All Agents" aggregate)
- Stats displayed as pixel-art styled cards:
  - Tool usage bar chart (horizontal bars, color per tool type)
  - Active/idle pie chart (or simple percentage bar)
  - Key metrics in grid layout (turn count, avg duration, etc.)
- "Export CSV" button for raw data

### Data Source

Reuses the same event stream as the Timeline — `useActivityTimeline.ts` computes aggregate stats from accumulated events.

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/components/StatsModal.tsx` | **New** — stats dashboard |
| `webview-ui/src/hooks/useActivityTimeline.ts` | Add `getAgentStats(id)` computed function |
| `webview-ui/src/components/BottomToolbar.tsx` | Add "Stats" button |

---

## Feature 5: Inter-Agent Interaction Visualization

### What
Visualize relationships between agents — parent/sub-agent connections, team hierarchies, message passing animations.

### Connection Lines

When sub-agents exist, draw dashed lines between parent and child characters on the canvas:
- Line from parent's position to sub-agent's position
- Color matches parent's palette
- Animated dash pattern (marching ants, 2px dash cycling)
- Opacity 0.4 so it doesn't clutter the scene
- Only drawn when both characters are visible

### Message Animation

When a sub-agent completes (sends result to parent):
- Small pixel "spark" or "envelope" sprite travels along the connection line
- 500ms travel time, ease-in-out
- Triggers high-five emote on arrival (ties into Feature 2)

### Team Hierarchy Overlay

New overlay mode (toggle button in bottom toolbar):
- Shows org chart of agent relationships
- Parent agents at top, sub-agents below with lines
- Badge showing each agent's current status
- Click agent in overlay to focus camera

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/office/engine/renderer.ts` | Add `renderConnections()` — draw lines between parent/child |
| `webview-ui/src/office/types.ts` | Add `ConnectionSprite` for traveling message animation |
| `webview-ui/src/office/engine/officeState.ts` | Track active connections, message travel animations |
| `webview-ui/src/constants.ts` | Connection line colors, dash pattern, travel speed |
| `webview-ui/src/components/TeamOverlay.tsx` | **New** — org chart overlay |
| `webview-ui/src/App.tsx` | Wire team overlay toggle |

---

## Feature 6: Custom Character Skins / Avatars

### What
Let users customize which skin each agent gets, import custom sprite sheets, and add accessories.

### Skin Assignment

Settings UI where users can:
- Assign a preferred palette (0-5) to specific agent slots (1st agent, 2nd agent, etc.)
- Lock a skin to a named agent profile (persisted by `isUserRenamed` label)
- Preview all 6 skins side-by-side

### Custom Sprite Import

- Import custom character PNG sprite sheets (112×96, same format as `char_0.png`–`char_5.png`)
- Validate dimensions and frame count
- Store in `~/.pixel-agents/skins/` directory
- Load alongside built-in skins
- Asset manager UI for managing imported skins

### Accessories System

Overlay sprites drawn on top of the character:
- Hat slot (renders above head)
- Item slot (renders at hand position)
- Accessories defined as small sprite sheets (16×8 or 8×8)
- Built-in accessories: hard hat, coffee mug, headphones, glasses, party hat
- Accessories persist per agent (stored alongside palette/hueShift)

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/components/SkinPickerModal.tsx` | **New** — skin assignment + preview UI |
| `webview-ui/src/office/sprites/accessories.ts` | **New** — accessory sprite definitions |
| `webview-ui/src/office/engine/renderer.ts` | Render accessory layer on top of character sprite |
| `webview-ui/src/office/types.ts` | Add `accessory` field to `Character`, skin preference types |
| `src/PixelAgentsViewProvider.ts` | Persist skin preferences, load custom skins from disk |
| `src/assetLoader.ts` | Load custom skin PNGs from `~/.pixel-agents/skins/` |
| `src/constants.ts` | Skin directory path, max custom skin count |

---

## Feature 7: Office Ambiance / Environment

### What
Make the office feel alive with environmental effects — day/night lighting, weather, ambient furniture animations.

### Day/Night Cycle

- Canvas overlay that shifts color temperature based on real clock time
- Morning (6am-10am): warm orange tint, 5% opacity
- Daytime (10am-4pm): no tint (clear)
- Evening (4pm-7pm): warm amber tint, 8% opacity
- Night (7pm-6am): cool blue tint, 12% opacity, lamp furniture glows
- Smooth transitions between periods (30min fade)
- Toggle on/off in settings (default: off — opt-in feature)

### Weather Effects

Canvas-level particle systems (no DOM elements):
- **Rain**: diagonal blue lines falling across the office, subtle
- **Snow**: small white dots drifting down slowly
- **Sunshine**: diagonal yellow rays from top-left corner
- Purely decorative, rendered as a canvas overlay after scene
- User selects weather from a dropdown (none/rain/snow/sunshine)
- Persisted in settings

### Ambient Furniture Animations

Select furniture items get idle animations:
- **Ceiling fan**: rotating blades (4-frame sprite cycle)
- **Clock**: ticking second hand (2-frame, 1s per frame)
- **Coffee machine**: steam particles rising (canvas-drawn)
- **Plant**: subtle sway (2-frame, 3s per frame)
- Requires adding `animationFrames?: SpriteData[]` to `FurnitureCatalogEntry`
- Animation timer tracked per furniture instance in renderer

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/office/engine/renderer.ts` | Add `renderAmbiance()` — day/night overlay, weather particles |
| `webview-ui/src/office/engine/ambiance.ts` | **New** — day/night calculation, weather particle system |
| `webview-ui/src/office/types.ts` | Add `AmbianceSettings`, weather types |
| `webview-ui/src/constants.ts` | Day/night time ranges, tint colors, particle counts |
| `webview-ui/src/components/SettingsModal.tsx` | Add ambiance toggles (day/night, weather dropdown) |
| `src/PixelAgentsViewProvider.ts` | Persist ambiance settings |

---

## Feature 8: Minimap

### What
A small overview map in the corner showing the full office layout with agent positions, for navigating large offices.

### Minimap Rendering

- Fixed-size overlay (120×80px) in the top-right or bottom-right corner
- Renders the full office at ~1px per tile (scales to fit)
- Floor tiles shown as colored dots
- Walls shown as dark lines
- Furniture shown as darker colored blocks
- Agents shown as bright colored dots (palette color), pulsing if active
- Current viewport shown as a white rectangle outline
- Semi-transparent background (70% opacity)

### Interaction

- Click on minimap to jump camera to that location
- Drag on minimap to pan the main view
- Hover shows tooltip with agent name if over an agent dot
- Toggle visibility via a small button on the minimap itself or in settings

### Implementation

Render minimap to a separate small canvas element (not the main canvas) for performance. Update at 10fps (not every frame) since it's overview-level detail.

### Implementation Files

| File | Changes |
|------|---------|
| `webview-ui/src/components/Minimap.tsx` | **New** — minimap canvas + interaction |
| `webview-ui/src/App.tsx` | Render Minimap component, pass officeState |
| `webview-ui/src/constants.ts` | Minimap dimensions, update rate, dot sizes |
| `webview-ui/src/components/SettingsModal.tsx` | Minimap visibility toggle |

---

## Feature 9: Multi-Layout / Room System

### What
Instead of one flat office, support multiple "rooms" that agents can be assigned to. Each room has its own layout, and agents walk between rooms.

### Room Data Model

```typescript
interface Room {
  id: string              // UUID
  name: string            // "Dev Room", "Meeting Room", "Server Room"
  layout: OfficeLayout    // Full layout per room
  theme?: string          // Optional theme preset
}

interface RoomSystem {
  rooms: Room[]
  activeRoomId: string    // Currently viewed room
  agentRoomAssignments: Record<number, string>  // agentId → roomId
}
```

### Room Navigation

- Tab bar above the office canvas showing room names
- Click tab to switch view to that room
- Keyboard shortcuts: Ctrl+1/2/3/etc. for quick room switching
- "+" button to create new room (starts with empty layout)
- Right-click tab to rename or delete room

### Agent Room Assignment

- Drag agent dot from minimap to a different room tab
- Or: in Agent Manager, dropdown to assign agent to a room
- When agent switches rooms: despawn from current room (matrix effect), spawn in new room
- Each room has its own seat assignments

### Room Themes

Preset floor/wall color schemes:
- **Office** (default) — gray floors, blue walls
- **Lab** — white floors, white walls
- **Lounge** — wood floors, warm walls
- **Server Room** — dark floors, dark walls with blinking electronics
- Theme just sets default floor/wall colors — user can still customize

### Persistence

- All rooms stored in `~/.pixel-agents/rooms.json` (replaces single `layout.json`)
- Migration: existing `layout.json` becomes Room 1 ("Main Office")
- Cross-window sync via file watcher (same pattern as current layout watching)

### Implementation Files

| File | Changes |
|------|---------|
| `src/roomManager.ts` | **New** — room CRUD, agent assignment, persistence |
| `src/layoutPersistence.ts` | Refactor to handle multi-room file format |
| `webview-ui/src/components/RoomTabs.tsx` | **New** — room tab bar UI |
| `webview-ui/src/office/engine/officeState.ts` | Support room switching (rebuild layout, reassign characters) |
| `webview-ui/src/hooks/useExtensionMessages.ts` | Handle room-related messages |
| `webview-ui/src/App.tsx` | Render room tabs, wire room switching |
| `src/PixelAgentsViewProvider.ts` | Room message handlers, persistence |

---

## Feature 10: Persistent Agent Profiles

### What
Named agent profiles that persist across sessions — lifetime stats, preferred seat, custom label, accumulated history.

### Profile Data Model

```typescript
interface AgentProfile {
  id: string                    // UUID, stable across sessions
  name: string                  // User-assigned name ("Grant's Claude", "Research Bot")
  preferredPalette: number      // 0-5
  preferredHueShift: number     // Degrees
  preferredSeatId: string | null // Always returns to this desk
  accessory: string | null      // Accessory ID (ties into Feature 6)
  lifetimeStats: {
    totalActiveTime: number     // Seconds
    totalIdleTime: number       // Seconds
    totalTurns: number
    totalToolUses: Record<string, number>  // Tool name → count
    totalPermissionWaits: number
    totalSubagentSpawns: number
    sessionsCount: number
    firstSeen: number           // Timestamp
    lastSeen: number            // Timestamp
  }
  isActive: boolean             // Currently has a live terminal
}
```

### Profile Matching

When an agent appears (terminal created or headless detected):
1. Check if the JSONL session name matches any profile name
2. If match: bind agent to profile, restore palette/seat/accessory
3. If no match: create new profile with the session name
4. User can manually bind via Agent Manager

### Profile UI

New "Profiles" tab in Agent Manager or a separate modal:
- List of all known profiles (active highlighted, inactive dimmed)
- Per-profile: avatar preview, name, lifetime stats summary
- Edit profile: rename, change palette, assign seat, add accessory
- Delete profile (clears history)
- "Merge profiles" for when the same agent shows up under different names

### Persistence

- Stored in `~/.pixel-agents/profiles.json`
- Updated on agent close (accumulate session stats)
- Loaded on extension activate, sent to webview with `existingAgents`

### Implementation Files

| File | Changes |
|------|---------|
| `src/profileManager.ts` | **New** — profile CRUD, matching, stat accumulation |
| `src/types.ts` | Add `AgentProfile` interface |
| `src/PixelAgentsViewProvider.ts` | Load profiles on startup, match to agents, persist on close |
| `src/agentManager.ts` | Profile matching on agent create/restore |
| `webview-ui/src/components/ProfileModal.tsx` | **New** — profile management UI |
| `webview-ui/src/components/AgentManagerModal.tsx` | Add profile column/link |
| `src/constants.ts` | Profile file path, matching thresholds |

---

## Implementation Priority

### Phase 1 — Core v2 (ship first)
1. **Customizable Alert System** (Feature 1) — highest user impact, addresses real workflow needs
2. **Agent Emotes** (Feature 2) — high visual payoff, makes the office feel alive

### Phase 2 — Observability
3. **Agent Activity Timeline** (Feature 3) — understand what agents are doing over time
4. **Agent Statistics Dashboard** (Feature 4) — aggregate insights

### Phase 3 — Visual Polish
5. **Inter-Agent Interactions** (Feature 5) — team visualization
6. **Office Ambiance** (Feature 7) — day/night, weather, ambient animations
7. **Minimap** (Feature 8) — navigation for large offices

### Phase 4 — Advanced
8. **Custom Character Skins** (Feature 6) — personalization
9. **Multi-Layout Rooms** (Feature 9) — workspace organization
10. **Persistent Agent Profiles** (Feature 10) — long-term agent identity

---

## Version Targets

| Version | Features | Theme |
|---------|----------|-------|
| v2.0.0 | Alerts + Emotes | "The office comes alive" |
| v2.1.0 | Timeline + Stats | "Know your agents" |
| v2.2.0 | Interactions + Ambiance + Minimap | "A living workspace" |
| v2.3.0 | Skins + Rooms + Profiles | "Make it yours" |
