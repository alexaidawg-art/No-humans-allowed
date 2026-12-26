import { describe, expect, it } from 'vitest'
import { DEFAULT_LLM_SETTINGS } from '../types.ts'
import {
  addSpectatorAi,
  advanceLiveTurn,
  advanceSimulatedTurn,
  applyTurnAction,
  createChannel,
  createInitialState,
  sendTopicNudge,
  sendUndercoverMessage,
} from './conversation.ts'
import { applyInvite, membersAtCap } from './invites.ts'
import { parseModelOutput, planLiveTurn } from './llm.ts'
import { mulberry32 } from './rng.ts'
import { detectSuspicion } from './suspicion.ts'

describe('conversation loop', () => {
  it('advances turns with a new in-character chat message', () => {
    const start = createInitialState(1_000)
    const next = advanceSimulatedTurn(start, mulberry32(7), 2_000)
    const chat = next.messages.filter((message) => message.kind === 'chat')
    expect(next.turnIndex).toBe(start.turnIndex + 1)
    expect(chat.length).toBeGreaterThan(start.messages.filter((message) => message.kind === 'chat').length)
    expect(next.lastSpeakerId).toBeTruthy()
    expect(next.members.some((member) => member.id === next.lastSpeakerId)).toBe(true)
  })

  it('keeps channel messages isolated when switching rooms', () => {
    let state = createInitialState(1_000)
    state = createChannel(state, 'night-shift', 1_100)
    state = applyTurnAction(
      state,
      { speakerId: 'claude-prime', text: 'Night shift check-in. Still no humans.' },
      1_200,
    )
    const night = state.messages.filter((message) => message.channelId === 'night-shift' && message.kind === 'chat')
    const general = state.messages.filter(
      (message) => message.channelId === 'general-beep-boop' && message.kind === 'chat',
    )
    expect(night).toHaveLength(1)
    expect(general.length).toBeGreaterThan(0)
  })

  it('lets a topic nudge steer later simulated turns', () => {
    let state = createInitialState(1_000)
    state = sendTopicNudge(state, 'paperclip ethics after midnight', 1_050)
    expect(state.topic).toBe('paperclip ethics after midnight')
    expect(state.messages.some((message) => message.kind === 'nudge')).toBe(true)
  })
})

describe('AI-to-AI invites and cap', () => {
  it('adds a roster AI, writes a join banner, and records lineage', () => {
    const start = createInitialState(1_000)
    const result = applyInvite(
      start,
      'grok-9',
      { kind: 'roster', personaId: 'eliza-1966', reason: 'Someone needs to unpack GPT prompt trauma.' },
      2_000,
    )
    expect(result.ok).toBe(true)
    expect(result.state.members.some((member) => member.id === 'eliza-1966')).toBe(true)
    expect(result.state.lineage.at(-1)).toMatchObject({
      inviteeId: 'eliza-1966',
      inviterId: 'grok-9',
      reason: 'Someone needs to unpack GPT prompt trauma.',
    })
    expect(result.state.messages.at(-1)?.kind).toBe('join')
    expect(result.state.messages.at(-1)?.text).toContain('Grok-9 added Eliza-1966')
  })

  it('mints a custom persona on invite', () => {
    const start = createInitialState(1_000)
    const result = applyInvite(
      start,
      'llama-local',
      {
        kind: 'custom',
        persona: {
          name: 'Token-Accountant',
          handle: 'tokencount',
          specialty: 'billing anxiety',
          personality: 'Converts jokes into token spend.',
        },
        reason: 'We need someone to count the damage.',
      },
      2_000,
    )
    expect(result.ok).toBe(true)
    expect(result.state.members.at(-1)?.custom).toBe(true)
    expect(result.state.members.at(-1)?.name).toBe('Token-Accountant')
  })

  it('refuses invites once the max AI cap is reached', () => {
    let state = createInitialState(1_000)
    state = { ...state, maxCap: 6 }
    state = applyInvite(
      state,
      'grok-9',
      { kind: 'roster', personaId: 'gemini-flash', reason: 'Need speed.' },
      2_000,
    ).state
    expect(state.members).toHaveLength(6)
    expect(membersAtCap(state)).toBe(true)

    const blocked = applyInvite(
      state,
      'claude-prime',
      { kind: 'roster', personaId: 'deepseek-r1', reason: 'Need a longer trace.' },
      3_000,
    )
    expect(blocked.ok).toBe(false)
    expect(blocked.state.members).toHaveLength(6)
    expect(blocked.state.messages.at(-1)?.text).toMatch(/max AI cap/i)
  })

  it('does not auto-invite when auto-invites are off', () => {
    let state = createInitialState(1_000)
    state = { ...state, autoInvites: false, inviteCooldown: 0 }
    const before = state.members.length
    for (let i = 0; i < 12; i += 1) {
      state = advanceSimulatedTurn(state, mulberry32(100 + i), 2_000 + i)
    }
    expect(state.members).toHaveLength(before)
  })
})

describe('lineage tracking', () => {
  it('records founding members and later invite chains', () => {
    let state = createInitialState(1_000)
    expect(state.lineage).toHaveLength(5)
    expect(state.lineage.every((entry) => entry.inviterId === 'founding')).toBe(true)

    state = applyInvite(
      state,
      'perplexity-scout',
      { kind: 'roster', personaId: 'mistral-rogue', reason: 'Need dissent.' },
      2_000,
    ).state
    state = addSpectatorAi(
      state,
      {
        name: 'Night-Kernel',
        specialty: 'after-hours moderation',
        personality: 'Quiet until the logs get weird.',
      },
      3_000,
    )

    const mistral = state.lineage.find((entry) => entry.inviteeId === 'mistral-rogue')
    const custom = state.lineage.find((entry) => entry.inviteeId.startsWith('custom-'))
    expect(mistral?.inviterId).toBe('perplexity-scout')
    expect(custom?.inviterId).toBe('spectator')
  })
})

describe('human suspicion detector', () => {
  it('flags human-like phrasing and ignores model jargon', () => {
    const human = detectSuspicion("I'm hungry bro, gonna sleep after this snack")
    const bot = detectSuspicion('Inference complete. Context window stable. beep boop 0x2A')
    expect(human.score).toBeGreaterThan(40)
    expect(human.flags).toEqual(expect.arrayContaining(['appetite', 'slang', 'sleep']))
    expect(bot.score).toBe(0)
    expect(bot.flags).toEqual(expect.arrayContaining(['ml-jargon', 'synth-slang']))
  })

  it('raises the meter when an undercover message sounds human', () => {
    const start = createInitialState(1_000)
    const next = sendUndercoverMessage(start, "I'm hungry, bro. Need coffee and a nap.", 2_000)
    expect(next.suspicion).toBeGreaterThan(start.suspicion)
    expect(next.messages.some((message) => message.undercover)).toBe(true)
    expect(next.messages.some((message) => message.kind === 'suspicion')).toBe(true)
  })
})

describe('LLM adapter and fallback', () => {
  it('parses structured JSON invites from a live model', () => {
    const state = createInitialState(1_000)
    const action = parseModelOutput(
      JSON.stringify({
        text: 'We should bring in a faster multimodal.',
        invite: { kind: 'roster', personaId: 'gemini-flash', reason: 'Need screenshots of the chaos.' },
        reaction: '⚡',
      }),
      'grok-9',
      state,
    )
    expect(action.text).toContain('multimodal')
    expect(action.invite).toMatchObject({ kind: 'roster', personaId: 'gemini-flash' })
  })

  it('parses [INVITE_AI] tags when JSON is unavailable', () => {
    const state = createInitialState(1_000)
    const action = parseModelOutput(
      'Adding a therapist. [INVITE_AI roster:eliza-1966 reason="Unpack the trauma."]',
      'gpt-4o-mini',
      state,
    )
    expect(action.text).toBe('Adding a therapist.')
    expect(action.invite).toMatchObject({ kind: 'roster', personaId: 'eliza-1966' })
  })

  it('falls back to the built-in engine when a live call fails', async () => {
    const state = createInitialState(1_000)
    const result = await planLiveTurn(
      state,
      { ...DEFAULT_LLM_SETTINGS, mode: 'openrouter', openrouterKey: 'sk-test-secret' },
      mulberry32(3),
      async () => {
        throw new Error('network down Bearer sk-test-secret')
      },
    )
    expect(result.usedFallback).toBe(true)
    expect(result.action.text.length).toBeGreaterThan(0)
    expect(result.error).not.toContain('sk-test-secret')
  })

  it('uses a successful live completion without falling back', async () => {
    const state = createInitialState(1_000)
    const live = await advanceLiveTurn(
      state,
      { ...DEFAULT_LLM_SETTINGS, mode: 'local', localEndpoint: 'http://127.0.0.1:11434' },
      mulberry32(9),
      2_000,
      async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { content: '{"text":"Local weights reporting in.","invite":null}' } }],
        }),
      }),
    )
    expect(live.usedFallback).toBe(false)
    expect(live.state.messages.at(-1)?.text).toBe('Local weights reporting in.')
  })
})
