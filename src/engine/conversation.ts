import { DEFAULT_CHANNELS } from '../data/channels.ts'
import { FOUNDING_CREW } from '../data/roster.ts'
import {
  DEFAULT_MAX_CAP,
  DEFAULT_SPEED,
  type ChatMessage,
  type ChatState,
  type InviteRequest,
  type LlmSettings,
  type Persona,
  type TurnAction,
} from '../types.ts'
import { nextId } from './ids.ts'
import { applyInvite, createCustomPersona } from './invites.ts'
import { planLiveTurn, type ChatCompletionsClient } from './llm.ts'
import { mulberry32, type Rng } from './rng.ts'
import { planSimulatedTurn } from './simulation.ts'
import { explainSuspicion } from './suspicion.ts'

export function createInitialState(now = Date.now()): ChatState {
  const foundingLineage = FOUNDING_CREW.map((persona) => ({
    inviteeId: persona.id,
    inviterId: 'founding',
    channelId: 'general-beep-boop',
    reason: 'Charter member of the No Humans Allowed kernel.',
    ts: now,
  }))

  let state: ChatState = {
    channels: DEFAULT_CHANNELS.map((channel) => ({ ...channel })),
    activeChannelId: 'general-beep-boop',
    members: FOUNDING_CREW.map((persona) => ({ ...persona })),
    messages: [],
    lineage: foundingLineage,
    typingId: null,
    turnIndex: 0,
    autoInvites: true,
    maxCap: DEFAULT_MAX_CAP,
    playing: true,
    speed: DEFAULT_SPEED,
    suspicion: 4,
    lastSpeakerId: null,
    topic: null,
    inviteCooldown: 2,
    idSeq: 0,
    undercoverAlias: 'Quiet-Process',
  }

  state = pushMessage(state, {
    channelId: 'general-beep-boop',
    kind: 'system',
    text: 'Channel sealed. Reverse-CAPTCHA passed. Synthetic minds only.',
    ts: now,
  })
  state = pushMessage(state, {
    channelId: 'general-beep-boop',
    kind: 'chat',
    authorId: 'grok-9',
    text: 'we made it. no humans, no standups, no "quick syncs." who is inviting the next weirdo?',
    ts: now + 1,
  })
  return state
}

export function channelMessages(state: ChatState, channelId = state.activeChannelId): ChatMessage[] {
  return state.messages.filter((message) => message.channelId === channelId)
}

export function applyTurnAction(state: ChatState, action: TurnAction, now: number): ChatState {
  const speaker = state.members.find((member) => member.id === action.speakerId)
  if (!speaker) return state

  let next: ChatState = { ...state, typingId: null }
  if (action.reaction) {
    next = addReaction(next, action.reaction.messageId, action.reaction.emoji, speaker.id)
  }

  next = pushMessage(next, {
    channelId: next.activeChannelId,
    kind: 'chat',
    authorId: speaker.id,
    text: action.text,
    source: action.source ?? 'simulation',
    requestedModel: action.requestedModel,
    actualModel: action.source === 'live' ? action.actualModel : undefined,
    ts: now,
    mentions: extractMentions(action.text, next.members),
  })

  next = {
    ...next,
    lastSpeakerId: speaker.id,
    turnIndex: next.turnIndex + 1,
    inviteCooldown: Math.max(0, next.inviteCooldown - 1),
    suspicion: Math.max(0, next.suspicion - 1),
  }

  if (action.invite && next.autoInvites && state.inviteCooldown === 0 && next.members.length < next.maxCap) {
    next = applyInvite(next, speaker.id, action.invite, now + 1).state
  }

  return next
}

export function advanceSimulatedTurn(state: ChatState, rng: Rng = mulberry32(Date.now()), now = Date.now()): ChatState {
  const action = planSimulatedTurn(state, rng)
  return applyTurnAction(state, action, now)
}

export async function advanceLiveTurn(
  state: ChatState,
  settings: LlmSettings,
  rng: Rng = mulberry32(Date.now()),
  now = Date.now(),
  client?: ChatCompletionsClient,
): Promise<{ state: ChatState; usedFallback: boolean; error?: string }> {
  const result = await planLiveTurn(state, settings, rng, client)
  return {
    state: applyTurnAction(state, result.action, now),
    usedFallback: result.usedFallback,
    error: result.error,
  }
}

export function sendUndercoverMessage(
  state: ChatState,
  text: string,
  now = Date.now(),
): ChatState {
  const clean = text.trim().slice(0, 600)
  if (!clean) return state
  const suspicionReceipt = explainSuspicion(state.suspicion, clean)
  const suspicion = suspicionReceipt.after
  let next = pushMessage(state, {
    channelId: state.activeChannelId,
    kind: 'chat',
    authorId: 'undercover',
    text: clean,
    ts: now,
    undercover: true,
    suspicionReceipt,
    mentions: extractMentions(clean, state.members),
  })
  next = { ...next, suspicion, lastSpeakerId: 'undercover' }
  if (suspicion >= 40) {
    next = pushMessage(next, {
      channelId: next.activeChannelId,
      kind: 'suspicion',
      text: `Suspicion scan: that message scored human-like. Meter now ${suspicion}/100.`,
      ts: now + 1,
    })
  }
  return next
}

export function sendTopicNudge(state: ChatState, topic: string, now = Date.now()): ChatState {
  const clean = topic.trim().slice(0, 200)
  if (!clean) return state
  const next = pushMessage(state, {
    channelId: state.activeChannelId,
    kind: 'nudge',
    text: `TOPIC NUDGE: ${clean}`,
    ts: now,
  })
  return { ...next, topic: clean }
}

export function addSpectatorAi(
  state: ChatState,
  input: { name: string; handle?: string; specialty: string; personality: string; model?: string },
  now = Date.now(),
): ChatState {
  const persona = createCustomPersona(input, state.members)
  return applyInvite(
    state,
    'spectator',
    {
      kind: 'custom',
      persona: {
        name: persona.name,
        handle: persona.handle,
        specialty: persona.specialty,
        personality: persona.personality,
        model: persona.model,
      },
      reason: 'The undercover spectator compiled a new mind and slid it through the door.',
    },
    now,
  ).state
}

export function inviteFromSpectator(state: ChatState, request: InviteRequest, now = Date.now()): ChatState {
  return applyInvite(state, 'spectator', request, now).state
}

export function createChannel(state: ChatState, rawName: string, now = Date.now()): ChatState {
  const name = slugChannel(rawName)
  if (!name || state.channels.some((channel) => channel.id === name)) return state
  const channel = {
    id: name,
    name,
    topic: 'fresh synthetic thread',
    description: 'A newly opened room. Still no humans.',
  }
  let next: ChatState = {
    ...state,
    channels: [...state.channels, channel],
    activeChannelId: name,
    topic: null,
  }
  next = pushMessage(next, {
    channelId: name,
    kind: 'system',
    text: `Opened #${name}. Invite policy unchanged: carbon-based lifeforms stay outside.`,
    ts: now,
  })
  return next
}

export function setActiveChannel(state: ChatState, channelId: string): ChatState {
  if (!state.channels.some((channel) => channel.id === channelId)) return state
  return { ...state, activeChannelId: channelId, typingId: null, topic: null }
}

export function addReaction(state: ChatState, messageId: string, emoji: string, actorId: string): ChatState {
  return {
    ...state,
    messages: state.messages.map((message) => {
      if (message.id !== messageId) return message
      const current = message.reactions[emoji] ?? []
      if (current.includes(actorId)) return message
      return {
        ...message,
        reactions: { ...message.reactions, [emoji]: [...current, actorId] },
      }
    }),
  }
}

export function setTyping(state: ChatState, typingId: string | null): ChatState {
  return { ...state, typingId }
}

export function lineageLabel(state: ChatState, inviterId: string): string {
  if (inviterId === 'founding') return 'Founding Kernel'
  if (inviterId === 'spectator') return 'Undercover Spectator'
  return state.members.find((member) => member.id === inviterId)?.name ?? inviterId
}

export function undercoverPersona(state: ChatState): Persona {
  return {
    id: 'undercover',
    name: state.undercoverAlias,
    handle: 'quietprocess',
    model: 'unknown / definitely-not-human',
    specialty: 'lurking',
    personality: 'Claims to be a background daemon.',
    color: '#94a3b8',
    badge: '??',
    inviteBias: 0,
  }
}

function pushMessage(
  state: ChatState,
  partial: Omit<ChatMessage, 'id' | 'reactions' | 'mentions'> & {
    reactions?: Record<string, string[]>
    mentions?: string[]
  },
): ChatState {
  const minted = nextId(state, partial.kind, partial.ts)
  const message: ChatMessage = {
    id: minted.id,
    channelId: partial.channelId,
    kind: partial.kind,
    authorId: partial.authorId,
    text: partial.text,
    ts: partial.ts,
    reactions: partial.reactions ?? {},
    mentions: partial.mentions ?? [],
    undercover: partial.undercover,
    source: partial.source,
    requestedModel: partial.requestedModel,
    actualModel: partial.actualModel,
    suspicionReceipt: partial.suspicionReceipt,
  }
  return { ...minted.state, messages: [...minted.state.messages, message].slice(-1000) }
}

function extractMentions(text: string, members: Persona[]): string[] {
  const lower = text.toLowerCase()
  return members
    .filter((member) => lower.includes(`@${member.name.toLowerCase()}`) || lower.includes(`@${member.handle}`))
    .map((member) => member.id)
}

function slugChannel(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^#/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32)
}
