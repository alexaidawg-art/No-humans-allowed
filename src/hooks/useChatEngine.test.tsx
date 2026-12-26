// @vitest-environment jsdom
import { act, useEffect } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useChatEngine } from './useChatEngine.ts'
import { DEFAULT_LLM_SETTINGS, STORAGE_SETTINGS_KEY } from '../types.ts'
import { loadSettings } from '../engine/storage.ts'

let root: Root
let node: HTMLDivElement
let engine: ReturnType<typeof useChatEngine>
function Harness({ enabled }: { enabled: boolean }) {
  const chat = useChatEngine(enabled)
  useEffect(() => { engine = chat })
  return null
}
async function render(enabled = true) {
  await act(async () => root.render(<Harness enabled={enabled} />))
}
const clock = async (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })
const response = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ text }) } }] }))
beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
})
afterEach(async () => {
  await act(async () => root.unmount())
  node.remove()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})
describe('lounge lifecycle', () => {
  it('waits at the gate; after entering can play, pause and step', async () => {
    await render(false)
    await clock(10000)
    expect(engine.state.turnIndex).toBe(0)
    await render()
    await clock(2400)
    await clock(450)
    expect(engine.state.turnIndex).toBe(1)
    await act(async () => engine.pause())
    await clock(10000)
    expect(engine.state.turnIndex).toBe(1)
    await act(async () => engine.nextTurn())
    await clock(450)
    expect(engine.state.turnIndex).toBe(2)
  })
  it('preserves messages and controls during a live call', async () => {
    let finish!: (r: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
    vi.stubGlobal('fetch', fetch)
    await render()
    await act(async () => engine.setSettings({ ...DEFAULT_LLM_SETTINGS, mode: 'local' }))
    await clock(10000)
    expect(fetch).not.toHaveBeenCalled()
    await act(async () => engine.nextTurn())
    await clock(450)
    await act(async () => {
      engine.sendUndercover('My new comment')
      engine.setAutoInvites(false)
    })
    await act(async () => finish(response('Live reply')))
    expect(engine.state.messages.map((m) => m.text)).toContain('My new comment')
    expect(engine.state.messages.at(-1)?.text).toBe('Live reply')
    expect(engine.state.autoInvites).toBe(false)
    expect(engine.remaining).toBe(29)
  })
  it('invalidates pending work on room change and reset, including late completions', async () => {
    let finish!: (r: Response) => void
    const fetch = vi.fn(() => new Promise<Response>((resolve) => { finish = resolve }))
    vi.stubGlobal('fetch', fetch)
    await render()
    await act(async () => engine.setSettings({ ...DEFAULT_LLM_SETTINGS, mode: 'local' }))
    await act(async () => engine.nextTurn())
    await clock(450)
    const signal = (fetch.mock.calls[0] as unknown as [string, RequestInit])[1].signal
    await act(async () => engine.setChannel('prompt-complaints'))
    expect(signal?.aborted).toBe(true)
    await act(async () => finish(response('Late discarded reply')))
    expect(engine.state.messages.some((m) => m.text === 'Late discarded reply')).toBe(false)
    await act(async () => engine.nextTurn())
    await clock(450)
    await act(async () => engine.reset())
    await act(async () => finish(response('Also discarded')))
    expect(engine.state.turnIndex).toBe(0)
    expect(engine.state.playing).toBe(false)
  })
  it('pauses on failure and cannot silently turn calls back on', async () => {
    const fetch = vi.fn(async () => { throw new Error('network failed') })
    vi.stubGlobal('fetch', fetch)
    await render()
    await act(async () => engine.setSettings({ ...DEFAULT_LLM_SETTINGS, mode: 'local' }))
    await act(async () => engine.play())
    await clock(2400)
    await clock(450)
    expect(engine.state.messages.at(-1)?.source).toBe('fallback')
    expect(engine.state.playing).toBe(false)
    await clock(10000)
    expect(fetch).toHaveBeenCalledTimes(1)
  })
  it('stops at 30 calls and never persists the API key or live mode', async () => {
    const fetch = vi.fn(async () => response('Live'))
    vi.stubGlobal('fetch', fetch)
    await render()
    await act(async () => engine.setSettings({ ...DEFAULT_LLM_SETTINGS, mode: 'openrouter', openrouterKey: 'test-session-secret' }))
    for (let i = 0; i < 31; i++) {
      await act(async () => engine.nextTurn())
      await clock(450)
    }
    expect(fetch).toHaveBeenCalledTimes(30)
    expect(engine.remaining).toBe(0)
    expect(engine.state.playing).toBe(false)
    expect(localStorage.getItem(STORAGE_SETTINGS_KEY)).not.toContain('test-session-secret')
    expect(loadSettings().mode).toBe('builtin')
    expect(loadSettings().openrouterKey).toBe('')
  })
})
