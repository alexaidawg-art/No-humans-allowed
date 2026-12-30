import {
  DEFAULT_LLM_SETTINGS,
  STORAGE_GATE_KEY,
  STORAGE_SETTINGS_KEY,
  STORAGE_STATE_KEY,
  type ChatMessage,
  type ChatState,
  type EntryMode,
  type LlmSettings,
} from '../types.ts'
import { createInitialState } from './conversation.ts'

export function loadState(): ChatState | null {
  const stored = readJson<ChatState>(STORAGE_STATE_KEY)
  if (!stored || !Array.isArray(stored.members) || !stored.members.length || !Array.isArray(stored.channels) || !stored.channels.some((c) => c.id === stored.activeChannelId) || !Array.isArray(stored.messages) || !Array.isArray(stored.lineage) || !Number.isFinite(stored.turnIndex) || !Number.isFinite(stored.idSeq)) return null
  return { ...stored, typingId: null, playing: false, messages: stored.messages.slice(-1000).map(migrateLegacyProvenance) }
}

/** Older v1 saves used actualModel for the requested model, not provider metadata. */
function migrateLegacyProvenance(message: ChatMessage): ChatMessage {
  if (message.source !== 'live' || message.requestedModel !== undefined) return message
  return { ...message, requestedModel: message.actualModel ?? '(unavailable)', actualModel: undefined }
}

export function saveState(state: ChatState): void {
  writeJson(STORAGE_STATE_KEY, { ...state, typingId: null })
}

export function loadSettings(): LlmSettings {
  const stored = readJson<Partial<LlmSettings>>(STORAGE_SETTINGS_KEY)
  const settings: LlmSettings = { ...DEFAULT_LLM_SETTINGS, ...stored, openrouterKey: '', mode: 'builtin' }
  saveSettings(settings) // scrub any legacy persisted key
  return settings
}

export function saveSettings(settings: LlmSettings): void {
  writeJson(STORAGE_SETTINGS_KEY, { ...settings, mode: 'builtin', openrouterKey: '' })
}

export function loadGate(): EntryMode | null {
  let value: string | null = null
  try { value = localStorage.getItem(STORAGE_GATE_KEY) } catch { /* private browsing */ }
  return value === 'bot' || value === 'spectator' ? value : null
}

export function saveGate(mode: EntryMode): void {
  try { localStorage.setItem(STORAGE_GATE_KEY, mode) } catch { /* private browsing */ }
}

export function clearGate(): void {
  try { localStorage.removeItem(STORAGE_GATE_KEY) } catch { /* private browsing */ }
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
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* Keep current session usable if storage is full or disabled. */ }
}
