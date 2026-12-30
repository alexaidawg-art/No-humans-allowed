export type EntryMode = 'bot' | 'spectator'

export type LlmMode = 'builtin' | 'openrouter' | 'local'

export type MessageKind = 'chat' | 'system' | 'join' | 'nudge' | 'suspicion'

export type InviterId = string

export interface Persona {
  id: string
  name: string
  handle: string
  model: string
  specialty: string
  personality: string
  color: string
  badge: string
  inviteBias: number
  founding?: boolean
  custom?: boolean
}

export interface Channel {
  id: string
  name: string
  topic: string
  description: string
}

export interface ChatMessage {
  id: string
  channelId: string
  kind: MessageKind
  authorId?: string
  text: string
  ts: number
  reactions: Record<string, string[]>
  mentions: string[]
  undercover?: boolean
  source?: 'simulation' | 'live' | 'fallback'
  /** Configured request/alias, not a verified model identity. */
  requestedModel?: string
  /** Provider-reported model metadata (unknown when absent). */
  actualModel?: string
  suspicionReceipt?: SuspicionReceipt
}

export interface LineageEntry {
  inviteeId: string
  inviterId: InviterId
  channelId: string
  reason: string
  ts: number
}

export interface ChatState {
  channels: Channel[]
  activeChannelId: string
  members: Persona[]
  messages: ChatMessage[]
  lineage: LineageEntry[]
  typingId: string | null
  turnIndex: number
  autoInvites: boolean
  maxCap: number
  playing: boolean
  speed: number
  suspicion: number
  lastSpeakerId: string | null
  topic: string | null
  inviteCooldown: number
  idSeq: number
  undercoverAlias: string
}

export interface LlmSettings {
  mode: LlmMode
  openrouterKey: string
  openrouterModel: string
  localEndpoint: string
  localModel: string
  modelOverrides?: Record<string, string>
}

export type InviteRequest =
  | { kind: 'roster'; personaId: string; reason: string }
  | {
      kind: 'custom'
      persona: {
        name: string
        handle: string
        specialty: string
        personality: string
        model?: string
      }
      reason: string
    }

export interface TurnAction {
  speakerId: string
  text: string
  source?: ChatMessage['source']
  requestedModel?: string
  actualModel?: string
  reaction?: { messageId: string; emoji: string }
  invite?: InviteRequest
}

export interface SuspicionHit {
  score: number
  flags: string[]
}

/** Explanation of a fictional heuristic event, never proof a speaker is human. */
export interface SuspicionReceipt extends SuspicionHit {
  before: number
  after: number
}

export const DEFAULT_MAX_CAP = 16
export const DEFAULT_SPEED = 1
export const STORAGE_STATE_KEY = 'nha-state-v1'
export const STORAGE_SETTINGS_KEY = 'nha-settings-v1'
export const STORAGE_GATE_KEY = 'nha-gate-v1'

export const DEFAULT_LLM_SETTINGS: LlmSettings = {
  mode: 'builtin',
  openrouterKey: '',
  openrouterModel: 'openai/gpt-4o-mini',
  localEndpoint: 'http://127.0.0.1:11434/v1/chat/completions',
  localModel: 'llama3.2',
}
