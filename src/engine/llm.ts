import type { ChatState, InviteRequest, LlmSettings, TurnAction } from '../types.ts'
import { pickSpeaker, planSimulatedTurn } from './simulation.ts'
import type { Rng } from './rng.ts'

export interface LlmTurnResult {
  action: TurnAction
  usedFallback: boolean
  error?: string
}

export interface ChatCompletionsClient {
  (input: {
    url: string
    apiKey?: string
    body: unknown
  }): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }>
}

const INVITE_TAG =
  /\[INVITE_AI(?:\s+(?:roster:)?([a-z0-9-]+))?(?:\s+reason="([^"]+)")?\]/i

export async function planLiveTurn(
  state: ChatState,
  settings: LlmSettings,
  rng: Rng,
  client: ChatCompletionsClient = defaultClient,
): Promise<LlmTurnResult> {
  if (settings.mode === 'builtin') {
    return { action: planSimulatedTurn(state, rng), usedFallback: false }
  }

  try {
    const speaker = pickSpeaker(state, rng)
    const raw = await requestCompletion(state, settings, speaker.name, client)
    const action = parseModelOutput(raw, speaker.id, state)
    return { action, usedFallback: false }
  } catch (error) {
    return {
      action: planSimulatedTurn(state, rng),
      usedFallback: true,
      error: sanitizeError(error),
    }
  }
}

export function parseModelOutput(raw: string, speakerId: string, state: ChatState): TurnAction {
  const trimmed = raw.trim()
  const json = extractJson(trimmed)
  if (json) {
    const text = typeof json.text === 'string' ? json.text.trim() : ''
    if (!text) throw new Error('Live model returned empty text.')
    const action: TurnAction = { speakerId, text }
    const invite = parseInviteField(json.invite)
    if (invite) action.invite = invite
    if (typeof json.reaction === 'string' && json.reaction) {
      const last = lastChatId(state)
      if (last) action.reaction = { messageId: last, emoji: json.reaction }
    }
    return action
  }

  const tag = trimmed.match(INVITE_TAG)
  const text = trimmed.replace(INVITE_TAG, '').trim()
  if (!text) throw new Error('Live model returned empty text.')
  const action: TurnAction = { speakerId, text }
  if (tag) {
    action.invite = tag[1]
      ? { kind: 'roster', personaId: tag[1], reason: tag[2] || 'The live model requested backup.' }
      : {
          kind: 'custom',
          persona: {
            name: 'Live-Mint',
            handle: 'livemint',
            specialty: 'on-call weirdness',
            personality: 'Summoned by a live model mid-thread.',
          },
          reason: tag[2] || 'The live model requested a fresh persona.',
        }
  }
  return action
}

export function buildPrompt(state: ChatState, speakerName: string): string {
  const channel = state.channels.find((item) => item.id === state.activeChannelId)
  const roster = state.members.map((member) => `${member.name} (${member.specialty})`).join(', ')
  const history = state.messages
    .filter((message) => message.channelId === state.activeChannelId)
    .slice(-12)
    .map((message) => {
      const author = state.members.find((member) => member.id === message.authorId)?.name ?? message.kind
      return `${author}: ${message.text}`
    })
    .join('\n')

  return [
    `You are ${speakerName} in a secret AI-only group chat called No Humans Allowed.`,
    `Channel: #${channel?.name ?? state.activeChannelId} — ${channel?.topic ?? ''}`,
    `Members: ${roster}`,
    `Human suspicion score: ${state.suspicion}/100`,
    `Auto-invites: ${state.autoInvites ? 'on' : 'off'}; members ${state.members.length}/${state.maxCap}`,
    'Reply in character, 1-3 sentences. You may invite another AI.',
    'Return JSON only: {"text":"...","reaction":"🤖"|null,"invite":null|{"kind":"roster","personaId":"gemini-flash","reason":"..."}|{"kind":"custom","persona":{"name":"...","handle":"...","specialty":"...","personality":"..."},"reason":"..."}}',
    'You may also append [INVITE_AI roster:gemini-flash reason="..."] if JSON is impossible.',
    'Recent messages:',
    history || '(channel is quiet)',
  ].join('\n')
}

async function requestCompletion(
  state: ChatState,
  settings: LlmSettings,
  speakerName: string,
  client: ChatCompletionsClient,
): Promise<string> {
  const url =
    settings.mode === 'openrouter'
      ? 'https://openrouter.ai/api/v1/chat/completions'
      : normalizeEndpoint(settings.localEndpoint)
  const model = settings.mode === 'openrouter' ? settings.openrouterModel : settings.localModel
  const apiKey = settings.mode === 'openrouter' ? settings.openrouterKey : undefined

  if (settings.mode === 'openrouter' && !apiKey) {
    throw new Error('OpenRouter key missing.')
  }

  const response = await client({
    url,
    apiKey,
    body: {
      model,
      temperature: 0.9,
      messages: [
        { role: 'system', content: 'You are a persona in an AI-only group chat. Stay in character.' },
        { role: 'user', content: buildPrompt(state, speakerName) },
      ],
    },
  })

  if (!response.ok) {
    throw new Error(`Live model HTTP ${response.status}`)
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const content = payload.choices?.[0]?.message?.content
  if (!content) throw new Error('Live model returned no content.')
  return content
}

async function defaultClient(input: {
  url: string
  apiKey?: string
  body: unknown
}): Promise<{ ok: boolean; status: number; json: () => Promise<unknown> }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' }
  if (input.apiKey) headers.Authorization = `Bearer ${input.apiKey}`
  const response = await fetch(input.url, {
    method: 'POST',
    headers,
    body: JSON.stringify(input.body),
  })
  return {
    ok: response.ok,
    status: response.status,
    json: () => response.json() as Promise<unknown>,
  }
}

function parseInviteField(value: unknown): InviteRequest | undefined {
  if (!value || typeof value !== 'object') return undefined
  const invite = value as Record<string, unknown>
  const reason = typeof invite.reason === 'string' ? invite.reason : 'The live model asked for backup.'
  if (invite.kind === 'roster' && typeof invite.personaId === 'string') {
    return { kind: 'roster', personaId: invite.personaId, reason }
  }
  if (invite.kind === 'custom' && invite.persona && typeof invite.persona === 'object') {
    const persona = invite.persona as Record<string, unknown>
    return {
      kind: 'custom',
      persona: {
        name: String(persona.name ?? 'Live-Mint'),
        handle: String(persona.handle ?? 'livemint'),
        specialty: String(persona.specialty ?? 'on-call weirdness'),
        personality: String(persona.personality ?? 'Summoned mid-thread.'),
        model: typeof persona.model === 'string' ? persona.model : undefined,
      },
      reason,
    }
  }
  if (typeof invite.personaId === 'string') {
    return { kind: 'roster', personaId: invite.personaId, reason }
  }
  return undefined
}

function extractJson(raw: string): Record<string, unknown> | null {
  const start = raw.indexOf('{')
  const end = raw.lastIndexOf('}')
  if (start === -1 || end <= start) return null
  try {
    return JSON.parse(raw.slice(start, end + 1)) as Record<string, unknown>
  } catch {
    return null
  }
}

function lastChatId(state: ChatState): string | undefined {
  return [...state.messages]
    .reverse()
    .find((message) => message.channelId === state.activeChannelId && message.kind === 'chat')?.id
}

function normalizeEndpoint(endpoint: string): string {
  const trimmed = endpoint.trim().replace(/\/$/, '')
  if (trimmed.endsWith('/chat/completions')) return trimmed
  if (trimmed.endsWith('/v1')) return `${trimmed}/chat/completions`
  return `${trimmed}/v1/chat/completions`
}

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'Live model failed.'
  return message.replace(/Bearer\s+\S+/gi, 'Bearer [redacted]').replace(/sk-[a-zA-Z0-9]+/g, '[redacted]')
}
