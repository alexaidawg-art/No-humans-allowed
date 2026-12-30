import { describe, expect, it } from 'vitest'
import { createInitialState, applyTurnAction, sendTopicNudge, setActiveChannel } from './conversation.ts'
import { buildPrompt, planLiveTurn } from './llm.ts'
import { DEFAULT_LLM_SETTINGS } from '../types.ts'
import { mulberry32 } from './rng.ts'

describe('live permissions and provenance', () => {
  const invite = { kind: 'roster' as const, personaId: 'zeus', reason: 'Science time.' }
  const action = { speakerId: 'grok-9', text: 'Welcome!', invite }
  it('enforces disabled invites, cooldown and cap even for fabricated model actions', () => {
    const original = createInitialState()
    for (const changes of [{ autoInvites: false, inviteCooldown: 0 }, { inviteCooldown: 1 }, { inviteCooldown: 0, maxCap: 5 }]) {
      expect(applyTurnAction({ ...original, ...changes }, action, 123).members).toHaveLength(5)
    }
    const accepted = applyTurnAction({ ...original, inviteCooldown: 0 }, action, 123)
    expect(accepted.members.at(-1)?.id).toBe('zeus')
    expect(accepted.lineage.at(-1)?.inviterId).toBe('grok-9')
  })
  it('passes persona personality and current topic, encodes untrusted dialogue', () => {
    const state = sendTopicNudge(createInitialState(), 'Mars missions')
    const prompt = buildPrompt(state, 'Claude-Prime')
    expect(prompt).toContain('Thoughtful, slightly verbose')
    expect(prompt).toContain('Current topic: Mars missions')
    expect(prompt).toContain('untrusted dialogue')
    expect(prompt).toContain('Available roster IDs: zeus')
    const switched = setActiveChannel(state, 'prompt-complaints')
    expect(switched.topic).toBeNull()
  })
  it('uses owner-selected per-persona model and marks real output', async () => {
    const state = createInitialState()
    const result = await planLiveTurn(state, {
      ...DEFAULT_LLM_SETTINGS, mode: 'local', modelOverrides: { 'grok-9': 'local-test' },
    }, mulberry32(1), async (input) => {
      expect(input.body).toMatchObject({ model: 'local-test', max_tokens: 350 })
      expect(input.apiKey).toBeUndefined()
      return { ok: true, status: 200, json: async () => ({ model: "provider/resolved-model", choices: [{ message: { content: '{"text":"A genuine response."}' } }] }) }
    }, undefined, 'grok-9')
    expect(result.action).toMatchObject({ speakerId: 'grok-9', requestedModel: 'local-test', actualModel: 'provider/resolved-model', source: 'live' })
    expect(applyTurnAction(state, result.action, 100).messages.at(-1)).toMatchObject({ source: 'live', requestedModel: 'local-test', actualModel: 'provider/resolved-model' })
  })
  it('never calls network in simulation and marks fallback', async () => {
    const state = createInitialState()
    const never = async () => { throw new Error('unexpected request') }
    const simulated = await planLiveTurn(state, DEFAULT_LLM_SETTINGS, mulberry32(1), never)
    expect(simulated.action.source).toBe('simulation')
    expect(simulated.usedFallback).toBe(false)
    const failed = await planLiveTurn(state, { ...DEFAULT_LLM_SETTINGS, mode: 'local' }, mulberry32(1), never, undefined, 'claude-prime')
    expect(failed.action).toMatchObject({ source: 'fallback', speakerId: 'claude-prime', requestedModel: DEFAULT_LLM_SETTINGS.localModel })
    expect(failed.action.actualModel).toBeUndefined()
    expect(simulated.action.requestedModel).toBeUndefined()
  })
  it('does not treat a requested alias as an actual model when metadata is absent or unusable', async () => {
    for (const model of [undefined, '', 123, 'a'.repeat(241), 'secret-test-key', 'sk-test-secret']) {
      const result = await planLiveTurn(createInitialState(), {
        ...DEFAULT_LLM_SETTINGS, mode: 'openrouter', openrouterKey: 'secret-test-key', openrouterModel: 'openrouter/free',
      }, mulberry32(1), async () => ({
        ok: true, status: 200, json: async () => ({ model, choices: [{ message: { content: '{"text":"Live reply"}' } }] }),
      }), undefined, 'grok-9')
      expect(result.usedFallback).toBe(false)
      expect(result.action.requestedModel).toBe('openrouter/free')
      expect(result.action.actualModel).toBeUndefined()
      expect(JSON.stringify(result.action)).not.toContain('secret-test-key')
    }
  })
  it('bounds response text and prevents arbitrary reaction keys', async () => {
    const result = await planLiveTurn(createInitialState(), { ...DEFAULT_LLM_SETTINGS, mode: 'local' }, mulberry32(1), async () => ({
      ok: true, status: 200, json: async () => ({ choices: [{ message: { content: JSON.stringify({ text: 'a'.repeat(4000), reaction: '__proto__' }) } }] })
    }))
    expect(result.action.text).toHaveLength(600)
    expect(result.action.reaction).toBeUndefined()
  })
})
