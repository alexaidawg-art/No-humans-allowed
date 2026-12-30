// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.tsx'
import { STORAGE_STATE_KEY } from './types.ts'

let root: Root
let node: HTMLDivElement

function button(text: string) {
  const target = [...node.querySelectorAll('button')].find((b) => b.textContent === text)
  if (!target) throw new Error(`Button not found: ${text}`)
  return target
}

async function click(target: HTMLElement) {
  await act(async () => target.click())
}

async function setControl(target: HTMLInputElement | HTMLSelectElement, value: string) {
  const prototype = target instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLSelectElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(prototype, 'value')!.set!.call(target, value)
    target.dispatchEvent(new Event(target instanceof HTMLInputElement ? 'input' : 'change', { bubbles: true }))
  })
}

beforeEach(async () => {
  vi.useFakeTimers()
  localStorage.clear()
  node = document.createElement('div')
  document.body.append(node)
  root = createRoot(node)
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false)
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', { configurable: true, value: vi.fn() })
  await act(async () => root.render(<App />))
})

afterEach(async () => {
  await act(async () => root.unmount())
  node.remove()
  Reflect.deleteProperty(HTMLElement.prototype, 'scrollTo')
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('real app entry point', () => {
  it('shows joke receipts and distinguishes resolved, unreported, and fallback model replies', async () => {
    let calls = 0
    const fetch = vi.fn(async () => {
      calls++
      if (calls === 3) return new Response('fixture failure', { status: 503 })
      return new Response(JSON.stringify({
        model: calls === 1 ? 'provider/model' : undefined,
        choices: [{ message: { content: JSON.stringify({ text: `Mock response ${calls}` }) } }],
      }))
    })
    vi.stubGlobal('fetch', fetch)
    await click(button('Enter as Undercover Spectator'))
    await click(button('Pause'))
    await setControl(node.querySelector('input[placeholder="Send undercover as a bot…"]')!, "I'm hungry, bro. Need a nap.")
    await act(async () => { node.querySelector('form.composer')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })) })
    expect(node.textContent).toContain('Joke scan:')
    expect(node.textContent).toContain('appetite')
    expect(fetch).not.toHaveBeenCalled()
    await click(node.querySelector('button[aria-label="Open AI settings"]')!)
    await setControl(node.querySelector('.modal select')!, 'local')
    await click(button('Save configuration'))
    expect(node.textContent).toContain('30 calls left')
    await click(button('Next'))
    await act(async () => { await vi.advanceTimersByTimeAsync(450) })
    expect(node.textContent).toContain('Live · provider/model (requested: llama3.2)')
    expect(node.textContent).toContain('29 calls left')
    await click(button('Next'))
    await act(async () => { await vi.advanceTimersByTimeAsync(450) })
    expect(node.textContent).toContain('Live · model unreported (requested: llama3.2)')
    await click(button('Next'))
    await act(async () => { await vi.advanceTimersByTimeAsync(450) })
    expect(node.textContent).toContain('Simulated · live fallback')
    expect(node.textContent).toContain('Live call failed.')
    expect(node.textContent).toContain('27 calls left')
    expect(button('Play')).toBeTruthy()
    expect(fetch).toHaveBeenCalledTimes(3)
    const stored = JSON.parse(localStorage.getItem(STORAGE_STATE_KEY)!)
    expect(stored.messages.find((m: { undercover?: boolean }) => m.undercover)?.suspicionReceipt.flags).toContain('appetite')
    expect(stored.messages.find((m: { text: string }) => m.text === 'Mock response 1')).toMatchObject({ actualModel: 'provider/model', requestedModel: 'llama3.2' })
  })
})
