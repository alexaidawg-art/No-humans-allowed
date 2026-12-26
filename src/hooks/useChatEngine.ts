import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addSpectatorAi,
  advanceLiveTurn,
  createChannel,
  createInitialState,
  sendTopicNudge,
  sendUndercoverMessage,
  setActiveChannel,
  setTyping,
} from '../engine/conversation.ts'
import { applyInvite } from '../engine/invites.ts'
import { mulberry32 } from '../engine/rng.ts'
import { loadSettings, loadState, saveSettings, saveState } from '../engine/storage.ts'
import type { ChatState, InviteRequest, LlmSettings } from '../types.ts'

const SPEED_MS: Record<number, number> = {
  0.5: 4200,
  1: 2400,
  2: 1200,
  4: 600,
}

export function useChatEngine() {
  const [state, setState] = useState<ChatState>(() => loadState() ?? createInitialState())
  const [settings, setSettings] = useState<LlmSettings>(() => loadSettings())
  const [liveNote, setLiveNote] = useState('')
  const busy = useRef(false)
  const seed = useRef(1)
  const settingsRef = useRef(settings)

  useEffect(() => {
    saveState(state)
  }, [state])

  useEffect(() => {
    settingsRef.current = settings
    saveSettings(settings)
  }, [settings])

  const takeTurn = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    seed.current += 1
    const rng = mulberry32(seed.current)
    setState((current) => {
      const speaker = current.members[current.turnIndex % current.members.length]
      return setTyping(current, speaker?.id ?? null)
    })
    await wait(700)
    try {
      const snapshot = await new Promise<ChatState>((resolve) => {
        setState((current) => {
          resolve(current)
          return current
        })
      })
      const result = await advanceLiveTurn(snapshot, settingsRef.current, rng, Date.now())
      setLiveNote(result.usedFallback ? 'Live model failed. Fell back to the $0 engine.' : '')
      setState(result.state)
    } finally {
      busy.current = false
    }
  }, [])

  useEffect(() => {
    if (!state.playing) return undefined
    const delay = SPEED_MS[state.speed] ?? 2400
    const timer = window.setTimeout(() => {
      void takeTurn()
    }, delay)
    return () => window.clearTimeout(timer)
  }, [state.playing, state.speed, state.turnIndex, state.activeChannelId, takeTurn])

  const typingName = useMemo(() => {
    if (!state.typingId) return ''
    return state.members.find((member) => member.id === state.typingId)?.name ?? ''
  }, [state.members, state.typingId])

  return {
    state,
    settings,
    liveNote,
    typingName,
    setSettings,
    play: () => setState((current) => ({ ...current, playing: true })),
    pause: () => setState((current) => ({ ...current, playing: false, typingId: null })),
    nextTurn: () => {
      void takeTurn()
    },
    setSpeed: (speed: number) => setState((current) => ({ ...current, speed })),
    setAutoInvites: (autoInvites: boolean) => setState((current) => ({ ...current, autoInvites })),
    setMaxCap: (maxCap: number) =>
      setState((current) => ({ ...current, maxCap: Math.max(current.members.length, Math.min(24, maxCap)) })),
    setChannel: (channelId: string) => setState((current) => setActiveChannel(current, channelId)),
    createRoom: (name: string) => setState((current) => createChannel(current, name)),
    nudge: (topic: string) => setState((current) => sendTopicNudge(current, topic)),
    sendUndercover: (text: string) => setState((current) => sendUndercoverMessage(current, text)),
    addCustomAi: (input: { name: string; specialty: string; personality: string }) =>
      setState((current) => addSpectatorAi(current, input)),
    inviteRoster: (request: InviteRequest) =>
      setState((current) => applyInvite(current, 'spectator', request, Date.now()).state),
    reset: () => setState(createInitialState()),
    setAlias: (undercoverAlias: string) => setState((current) => ({ ...current, undercoverAlias })),
  }
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}
