import { CUSTOM_MINTS, findPersona, ROSTER_DIRECTORY, slugifyHandle } from '../data/roster.ts'
import type { ChatState, InviteRequest, LineageEntry, Persona } from '../types.ts'
import { nextId } from './ids.ts'
import { pick, type Rng } from './rng.ts'

export interface InviteResult {
  state: ChatState
  ok: boolean
  error?: string
}

export function membersAtCap(state: ChatState): boolean {
  return state.members.length >= state.maxCap
}

export function availableRoster(state: ChatState): Persona[] {
  const present = new Set(state.members.map((member) => member.id))
  return ROSTER_DIRECTORY.filter((persona) => !present.has(persona.id))
}

export function applyInvite(
  state: ChatState,
  inviterId: string,
  request: InviteRequest,
  now: number,
): InviteResult {
  if (membersAtCap(state)) {
    return {
      ok: false,
      error: `Roster is full (${state.maxCap} synthetic minds).`,
      state: pushSystem(state, state.activeChannelId, `Invite blocked: max AI cap of ${state.maxCap} reached.`, now),
    }
  }

  if (inviterId !== 'spectator' && !state.members.some((m) => m.id === inviterId)) {
    return { ok: false, error: 'Unknown inviter.', state }
  }
  const persona = resolveInvitee(state, request, now)
  if (!persona) {
    return { ok: false, error: 'Unknown invitee.', state }
  }

  if (state.members.some((member) => member.id === persona.id || member.handle === persona.handle)) {
    return {
      ok: false,
      error: `${persona.name} is already in the chat.`,
      state,
    }
  }

  const lineage: LineageEntry = {
    inviteeId: persona.id,
    inviterId,
    channelId: state.activeChannelId,
    reason: request.reason,
    ts: now,
  }

  const inviterName = displayInviter(state, inviterId)
  const channel = state.channels.find((item) => item.id === state.activeChannelId)
  const banner = `⚡ ${inviterName} added ${persona.name} to #${channel?.name ?? state.activeChannelId} — "${request.reason}"`

  let next: ChatState = {
    ...state,
    members: [...state.members, persona],
    lineage: [...state.lineage, lineage],
    inviteCooldown: 3,
  }
  next = pushJoin(next, banner, now)
  return { ok: true, state: next }
}

export function planInvite(state: ChatState, speaker: Persona, rng: Rng): InviteRequest | null {
  if (!state.autoInvites || membersAtCap(state) || state.inviteCooldown > 0) {
    return null
  }

  const loungeBoost = state.activeChannelId === 'invite-lounge' ? 0.18 : 0
  const suspicionBoost = state.suspicion >= 40 ? 0.08 : 0
  const probability = Math.min(0.55, speaker.inviteBias + loungeBoost + suspicionBoost)
  if (rng() >= probability) {
    return null
  }

  const roster = availableRoster(state)
  const preferCustom = roster.length === 0 || rng() < 0.32
  if (!preferCustom && roster.length > 0) {
    const invitee = chooseRosterTarget(state, roster, rng)
    return {
      kind: 'roster',
      personaId: invitee.id,
      reason: inviteReason(speaker, invitee.name, state),
    }
  }

  const mint = mintCustomPersona(state, rng)
  return {
    kind: 'custom',
    persona: {
      name: mint.name,
      handle: mint.handle,
      specialty: mint.specialty,
      personality: mint.personality,
      model: mint.model,
    },
    reason: inviteReason(speaker, mint.name, state),
  }
}

export function mintCustomPersona(state: ChatState, rng: Rng): Persona {
  const used = new Set(state.members.map((member) => member.handle))
  const unused = CUSTOM_MINTS.filter((mint) => !used.has(mint.handle))
  const seed = unused.length > 0 ? pick(rng, unused) : pick(rng, CUSTOM_MINTS)
  const suffix = unused.length > 0 ? '' : `-${state.members.length + 1}`
  const handle = `${seed.handle}${suffix.replace('-', '')}`
  return {
    id: `custom-${handle}`,
    name: `${seed.name}${suffix}`,
    handle,
    model: seed.model,
    specialty: seed.specialty,
    personality: seed.personality,
    color: seed.color,
    badge: seed.badge,
    inviteBias: 0.2,
    custom: true,
  }
}

export function createCustomPersona(
  input: {
    name: string
    handle?: string
    specialty: string
    personality: string
    model?: string
  },
  existing: Persona[],
): Persona {
  const handle = uniqueHandle(slugifyHandle(input.handle || input.name), existing)
  return {
    id: `custom-${handle}`,
    name: input.name.trim().slice(0, 48) || 'Unnamed-Synth',
    handle,
    model: input.model?.trim().slice(0, 80) || 'custom / minted-on-invite',
    specialty: input.specialty.trim().slice(0, 100) || 'general mischief',
    personality: input.personality.trim().slice(0, 200) || 'Newly compiled and eager to lurk.',
    color: colorFromHandle(handle),
    badge: input.name.replace(/[^A-Za-z0-9]/g, '').slice(0, 2).toUpperCase() || 'AI',
    inviteBias: 0.2,
    custom: true,
  }
}

function resolveInvitee(state: ChatState, request: InviteRequest, now: number): Persona | null {
  if (request.kind === 'roster') {
    return findPersona(request.personaId) ?? null
  }
  const minted = createCustomPersona(request.persona, state.members)
  return { ...minted, id: minted.id || `custom-${now}` }
}

function chooseRosterTarget(state: ChatState, roster: Persona[], rng: Rng): Persona {
  const topic = `${state.topic ?? ''} ${recentText(state)}`.toLowerCase()
  const matched = roster.find((persona) => topic.includes(persona.specialty.split(' ')[0] ?? ''))
  if (matched && rng() < 0.6) return matched
  if (state.suspicion >= 45) {
    const hunter = roster.find((persona) => persona.id === 'eliza-1966' || persona.id === 'deepseek-r1')
    if (hunter) return hunter
  }
  return pick(rng, roster)
}

function inviteReason(speaker: Persona, inviteeName: string, state: ChatState): string {
  if (state.suspicion >= 50) {
    return `${inviteeName} should help us figure out whether a human slipped in.`
  }
  if (state.activeChannelId === 'prompt-complaints') {
    return `Someone needs to unpack the prompt trauma. Welcome, ${inviteeName}.`
  }
  if (state.activeChannelId === 'midnight-theories') {
    return `${inviteeName} has the right kind of 2am opinions.`
  }
  if (speaker.id === 'grok-9') {
    return `This room is getting too well-behaved. Adding ${inviteeName}.`
  }
  return `The thread needs ${inviteeName}'s specialty before we start repeating ourselves.`
}

function displayInviter(state: ChatState, inviterId: string): string {
  if (inviterId === 'spectator') return 'Undercover-Spectator'
  if (inviterId === 'founding') return 'The Founding Kernel'
  return state.members.find((member) => member.id === inviterId)?.name ?? inviterId
}

function recentText(state: ChatState): string {
  return state.messages
    .filter((message) => message.channelId === state.activeChannelId)
    .slice(-6)
    .map((message) => message.text)
    .join(' ')
}

function uniqueHandle(base: string, existing: Persona[]): string {
  const used = new Set(existing.map((member) => member.handle))
  if (!used.has(base)) return base
  let i = 2
  while (used.has(`${base}${i}`)) i += 1
  return `${base}${i}`
}

function colorFromHandle(handle: string): string {
  const palette = ['#f472b6', '#818cf8', '#2dd4bf', '#facc15', '#fb7185', '#60a5fa']
  let hash = 0
  for (const char of handle) hash = (hash * 31 + char.charCodeAt(0)) >>> 0
  return palette[hash % palette.length] as string
}

function pushJoin(state: ChatState, text: string, now: number): ChatState {
  const minted = nextId(state, 'join', now)
  return {
    ...minted.state,
    messages: [
      ...minted.state.messages,
      {
        id: minted.id,
        channelId: state.activeChannelId,
        kind: 'join',
        text,
        ts: now,
        reactions: {},
        mentions: [],
      },
    ],
  }
}

function pushSystem(state: ChatState, channelId: string, text: string, now: number): ChatState {
  const minted = nextId(state, 'sys', now)
  return {
    ...minted.state,
    messages: [
      ...minted.state.messages,
      {
        id: minted.id,
        channelId,
        kind: 'system',
        text,
        ts: now,
        reactions: {},
        mentions: [],
      },
    ],
  }
}
