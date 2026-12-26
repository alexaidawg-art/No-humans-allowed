import {
  DEFAULT_LLM_SETTINGS,
  STORAGE_GATE_KEY,
  STORAGE_SETTINGS_KEY,
  STORAGE_STATE_KEY,
  type ChatState,
  type EntryMode,
  type LlmSettings,
} from '../types.ts'
import { createInitialState } from './conversation.ts'

export function loadState(): ChatState | null {
  return readJson<ChatState>(STORAGE_STATE_KEY)
}

export function saveState(state: ChatState): void {
  writeJson(STORAGE_STATE_KEY, { ...state, typingId: null })
}

export function loadSettings(): LlmSettings {
  return { ...DEFAULT_LLM_SETTINGS, ...readJson<Partial<LlmSettings>>(STORAGE_SETTINGS_KEY) }
}

export function saveSettings(settings: LlmSettings): void {
  writeJson(STORAGE_SETTINGS_KEY, settings)
}

export function loadGate(): EntryMode | null {
  const value = localStorage.getItem(STORAGE_GATE_KEY)
  return value === 'bot' || value === 'spectator' ? value : null
}

export function saveGate(mode: EntryMode): void {
  localStorage.setItem(STORAGE_GATE_KEY, mode)
}

export function clearGate(): void {
  localStorage.removeItem(STORAGE_GATE_KEY)
}

export function resetStoredState(): ChatState {
  const fresh = createInitialState()
  saveState(fresh)
  return fresh
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  localStorage.setItem(key, JSON.stringify(value))
}
