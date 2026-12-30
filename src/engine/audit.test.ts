// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'
import { buildAudit, provenanceLabel } from './audit.ts'
import { createInitialState, sendUndercoverMessage, applyTurnAction } from './conversation.ts'
import { loadState, saveState } from './storage.ts'
import { STORAGE_STATE_KEY } from '../types.ts'

beforeEach(() => localStorage.clear())

describe('audit receipts and honest provenance', () => {
  it('persists the matched flags, score and actual clamped meter change on the triggering message', () => {
    const state = sendUndercoverMessage({ ...createInitialState(1000), suspicion: 90 }, "I'm hungry, bro. Need a nap.", 2000)
    const receipt = state.messages.find((m) => m.undercover)?.suspicionReceipt
    expect(receipt).toMatchObject({ before: 90, after: 100 })
    expect(receipt?.score).toBeGreaterThan(10)
    expect(receipt?.flags).toEqual(expect.arrayContaining(['appetite', 'slang', 'sleep']))
    expect(state.suspicion).toBe(100)
    saveState(state)
    const audit = buildAudit(loadState()!, 'test-date')
    expect(audit.version).toBe(2)
    expect(audit.messages.find((m) => m.undercover)?.suspicionReceipt).toEqual(receipt)
    expect(audit).not.toHaveProperty('settings')
    expect(audit).not.toHaveProperty('openrouterKey')
  })

  it('records below-threshold scans without claiming suspicious behavior', () => {
    const state = sendUndercoverMessage(createInitialState(1000), 'Inference complete.', 2000)
    expect(state.messages.at(-1)?.suspicionReceipt).toEqual({ before: 4, after: 4, score: 0, flags: ['ml-jargon'] })
    expect(state.messages.some((m) => m.kind === 'suspicion')).toBe(false)
  })

  it('keeps new provider-reported metadata across reload', () => {
    const state = applyTurnAction(createInitialState(), {
      speakerId: 'grok-9', text: 'hi', source: 'live', requestedModel: 'openrouter/free', actualModel: 'provider/model',
    }, 2000)
    saveState(state)
    const message = loadState()!.messages.at(-1)!
    expect(message).toMatchObject({ source: 'live', requestedModel: 'openrouter/free', actualModel: 'provider/model' })
    expect(provenanceLabel(message)).toBe('Live · provider/model (requested: openrouter/free)')
  })

  it('migrates v1 model attribution without inventing identity or old receipts', () => {
    const old = createInitialState()
    // Emulate the historical save shape rather than use the corrected turn application.
    old.messages.push({
      id: 'legacy', channelId: old.activeChannelId, kind: 'chat', text: 'Old live', ts: 2000,
      source: 'live', actualModel: 'openrouter/free', reactions: {}, mentions: [],
    })
    localStorage.setItem(STORAGE_STATE_KEY, JSON.stringify(old))
    const migrated = loadState()!
    const message = migrated.messages.at(-1)!
    expect(message.requestedModel).toBe('openrouter/free')
    expect(message.actualModel).toBeUndefined()
    expect(message.suspicionReceipt).toBeUndefined()
    expect(provenanceLabel(message)).toBe('Live · model unreported (requested: openrouter/free)')
    saveState(migrated)
    expect(loadState()!.messages.at(-1)).toEqual(JSON.parse(JSON.stringify(message)))
  })

  it('labels simulated fallback honestly and does not attach provider model claims to it', () => {
    const state = applyTurnAction(createInitialState(), {
      speakerId: 'grok-9', text: 'fallback', source: 'fallback', requestedModel: 'alias', actualModel: 'unexpected',
    }, 2000)
    const message = state.messages.at(-1)!
    expect(message.actualModel).toBeUndefined()
    expect(message.requestedModel).toBe('alias')
    expect(provenanceLabel(message)).toBe('Simulated · live fallback')
  })
})
