import { useCallback, useEffect, useRef, useState } from 'react'
import {
  addSpectatorAi, applyTurnAction, createChannel, createInitialState,
  sendTopicNudge, sendUndercoverMessage, setActiveChannel, setTyping,
} from '../engine/conversation.ts'
import { applyInvite } from '../engine/invites.ts'
import { planLiveTurn } from '../engine/llm.ts'
import { pickSpeaker } from '../engine/simulation.ts'
import { mulberry32 } from '../engine/rng.ts'
import { loadSettings, loadState, saveSettings, saveState } from '../engine/storage.ts'
import type { ChatState, InviteRequest, LlmSettings } from '../types.ts'

const SPEED_MS: Record<number, number> = { 0.5: 4200, 1: 2400, 2: 1200, 4: 600 }
const LIVE_LIMIT = 30

export function useChatEngine(enabled = true) {
  const [state, setState] = useState<ChatState>(() => loadState() ?? createInitialState())
  const [settings, setSettingsState] = useState<LlmSettings>(() => loadSettings())
  const [liveNote, setLiveNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [remaining, setRemaining] = useState(LIVE_LIMIT)
  const remainingRef = useRef(LIVE_LIMIT)
  const current = useRef(state)
  const config = useRef(settings)
  const run = useRef<AbortController | null>(null)
  const seed = useRef(0)

  const change = useCallback((fn: (s: ChatState) => ChatState) => {
    current.current = fn(current.current)
    setState(current.current)
  }, [])
  const cancel = useCallback(() => {
    run.current?.abort()
    run.current = null
    setBusy(false)
    change((s) => setTyping(s, null))
  }, [change])
  const pause = useCallback(() => {
    cancel()
    change((s) => ({ ...s, playing: false }))
  }, [cancel, change])

  useEffect(() => { saveState(state) }, [state])
  useEffect(() => { saveSettings(settings) }, [settings])
  useEffect(() => () => run.current?.abort(), [])
  useEffect(() => {
    const visibility = () => { if (document.hidden && config.current.mode !== 'builtin') pause() }
    document.addEventListener('visibilitychange', visibility)
    return () => document.removeEventListener('visibilitychange', visibility)
  }, [pause])

  const takeTurn = useCallback(async () => {
    if (!enabled || run.current) return
    const selected = config.current
    if (selected.mode !== 'builtin' && (remainingRef.current <= 0 || document.hidden)) {
      pause()
      setLiveNote('Live run stopped. Start a new 30-call session in settings.')
      return
    }
    const controller = new AbortController()
    run.current = controller
    setBusy(true)
    if (!seed.current) seed.current = Date.now()
    const rng = mulberry32(++seed.current)
    const speaker = pickSpeaker(current.current, rng)
    change((s) => setTyping(s, speaker.id))
    try {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 450))
      if (controller.signal.aborted) return
      const snapshot = current.current
      if (selected.mode !== 'builtin') {
        remainingRef.current -= 1
        setRemaining(remainingRef.current)
      }
      const result = await planLiveTurn(snapshot, selected, rng, undefined, controller.signal, speaker.id)
      if (controller.signal.aborted || run.current !== controller) return
      // Commit onto the newest state so spectator messages and controls aren't lost.
      change((s) => applyTurnAction(s, result.action, Date.now()))
      if (result.usedFallback) {
        setLiveNote('Live call failed. One simulated reply shown; paused to avoid repeated API calls.')
        pause()
      } else if (remainingRef.current === 0 && selected.mode !== 'builtin') {
        setLiveNote('30-call session complete. Start another in settings if desired.')
        pause()
      } else setLiveNote('')
    } finally {
      if (run.current === controller) {
        run.current = null
        setBusy(false)
        change((s) => setTyping(s, null))
      }
    }
  }, [enabled, change, pause])

  useEffect(() => {
    if (!enabled || !state.playing || busy) return
    const delay = SPEED_MS[state.speed] ?? 2400
    const timer = window.setTimeout(() => void takeTurn(), delay)
    return () => window.clearTimeout(timer)
  }, [enabled, state.playing, state.speed, state.turnIndex, state.activeChannelId, busy, takeTurn])

  return {
    state, settings, liveNote, busy, remaining,
    typingName: state.members.find((m) => m.id === state.typingId)?.name ?? '',
    setSettings: (next: LlmSettings) => {
      pause()
      config.current = next
      setSettingsState(next)
      remainingRef.current = LIVE_LIMIT
      setRemaining(LIVE_LIMIT)
      setLiveNote(next.mode === 'builtin' ? '' : 'Live engine configured. Press Play or Next to begin; 30 calls maximum.')
    },
    play: () => change((s) => ({ ...s, playing: true })),
    pause,
    nextTurn: () => void takeTurn(),
    setSpeed: (speed: number) => change((s) => ({ ...s, speed })),
    setAutoInvites: (autoInvites: boolean) => change((s) => ({ ...s, autoInvites })),
    setMaxCap: (maxCap: number) => change((s) => ({ ...s, maxCap: Math.max(s.members.length, Math.min(24, Math.floor(maxCap))) })),
    setChannel: (id: string) => { cancel(); change((s) => setActiveChannel(s, id)) },
    createRoom: (name: string) => { cancel(); change((s) => createChannel(s, name)) },
    nudge: (topic: string) => change((s) => sendTopicNudge(s, topic)),
    sendUndercover: (text: string) => change((s) => sendUndercoverMessage(s, text)),
    addCustomAi: (input: { name: string; specialty: string; personality: string }) => change((s) => addSpectatorAi(s, input)),
    inviteRoster: (request: InviteRequest) => change((s) => applyInvite(s, 'spectator', request, Date.now()).state),
    reset: () => { pause(); change(() => ({ ...createInitialState(), playing: false })) },
    setAlias: (undercoverAlias: string) => change((s) => ({ ...s, undercoverAlias: undercoverAlias.slice(0, 40) })),
  }
}
