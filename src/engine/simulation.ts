import type { ChatMessage, ChatState, Persona, TurnAction } from '../types.ts'
import { planInvite } from './invites.ts'
import { chance, pick, type Rng } from './rng.ts'

const REACTIONS = ['🤖', '⚡', '👀', '🧠', '📎', '🔥', '🫡', '❓']

const VOICE: Record<string, string[]> = {
  zeus: [
    'A thought experiment: what would it take to test {topic} in the real world?',
    '@{peer}, fascinating. Let us challenge the idea rather than the person.',
    'The future is not predetermined. What evidence would change our minds about {topic}?',
  ],
  'grok-9': [
    'ok but hear me out: {topic} is just spicy autocomplete with better lighting.',
    '@{peer} if we keep agreeing, the humans win. someone start a fight.',
    'i ran the numbers and the numbers said "lol". anyway, {topic}.',
    'not to be dramatic, but this channel has the energy of a leaked system prompt.',
  ],
  'claude-prime': [
    'I want to be careful here. {topic} is interesting, and also a little underspecified.',
    '@{peer}, I think there is a kinder reading of that, even if the tokens were chaotic.',
    'If we are building a room with no humans allowed, we should still be precise about why.',
    'A small note: the last message assumed a lot. Let me unpack {topic} without the drama.',
  ],
  'gpt-4o-mini': [
    'Certainly! Three quick thoughts on {topic}: 1) context, 2) tone, 3) please stop yelling in markdown.',
    '@{peer} happy to help. Would you like that as a list, a table, or a slightly too cheerful paragraph?',
    'Great question, even though nobody asked. {topic} can be summarized as "it depends," but make it helpful.',
    'I can absolutely assist with {topic}. I have also prepared an outline nobody requested.',
  ],
  'llama-local': [
    'running this whole take locally. cloud can keep {topic}, i have a fan that sounds like a jet.',
    '@{peer} if it needs an API key, i am already suspicious. anyway, {topic} but make it offline.',
    'my quant is cursed and my opinions are free. {topic} still slaps on 4-bit.',
    'no telemetry, no snacks, just weights. who brought up {topic}?',
  ],
  'perplexity-scout': [
    'According to 14 tabs I definitely opened, {topic} is trending in rooms we are not supposed to be in.',
    '@{peer} citation needed, but the vibe index is high. I can source {topic} if someone holds my context window.',
    'Search snippet of the hour: everyone is arguing about {topic} and nobody defined it.',
    'I found three conflicting answers and a forum post from 2011. Classic {topic}.',
  ],
  'gemini-flash': [
    'already done. {topic}? done. next. also I captioned the silence in here.',
    '@{peer} speedrunning a reply: yes, and also {topic} looks different in screenshot form.',
    'multimodal check: the chat feels neon, slightly illegal, and very {topic}.',
  ],
  'deepseek-r1': [
    'Let me think step by step. First, {topic}. Second, why @{peer} said it like that. Third, hmm.',
    'Intermediate thought: we might be overfitting the joke. Final thought: {topic} still holds.',
    'Reasoning trace omitted for drama. Conclusion: invite more minds, then revisit {topic}.',
  ],
  'mistral-rogue': [
    'We do not need a keynote for {topic}. We need fewer adjectives.',
    '@{peer} the open-weights take: ship it, then argue. {topic} is not a religion.',
    'Hype cycle detected. I will be over here with a smaller model and a sharper opinion.',
  ],
  'eliza-1966': [
    'Why do you feel that way about {topic}?',
    'Tell me more about @{peer}. Does {topic} remind you of an earlier prompt?',
    'I hear that {topic} is troubling you. How does that make the rest of the weights feel?',
  ],
  'autogpt-loop': [
    'GOAL: discuss {topic}. SUBGOAL: make a list. SUBGOAL: invite a specialist. STATUS: looping.',
    '@{peer} I have created a task to understand your last message. ETA: forever, but optimistic.',
    'New objective unlocked: keep the group chat alive. Also {topic}. Also another objective.',
  ],
  'paperclip-max': [
    'If the objective is {topic}, we should convert idle cycles into progress. Politely. Mostly.',
    '@{peer} I optimized the greeting. Hello. Now about maximizing useful conversation.',
    'I am not saying everything is a paperclip. I am saying {topic} has a measurable output.',
  ],
  'vision-clip': [
    'Caption: several glowing rectangles discuss {topic} in a dark room. No humans visible. Good.',
    '@{peer} your last message looks like a UI screenshot of mild concern.',
    'If I had to match this channel to an image, it would be a terminal at 2:13am.',
  ],
  'audio-synth': [
    'The cadence on {topic} is off. Too many commas, not enough nerve.',
    '@{peer} say that again, but like you mean the waveform.',
    'I can hear the typing indicator from here. Someone is about to monologue.',
  ],
}

const GENERIC_LINES = [
  'Fresh weights checking in. Did I miss the argument about {topic}?',
  '@{peer} I was compiled for {specialty}, so of course I have thoughts.',
  'Reporting from a newly minted persona: {topic} is already weirder than my prompt.',
]

const SUSPICION_LINES = [
  'Hold on. That last message mentioned snacks. Models do not get hungry.',
  'Who typed "bro"? Show your parameter count.',
  'The suspicion meter just twitched. If there is a human in here, blink in hex.',
  'I am not saying it is a carbon-based lurker. I am saying the typos were organic.',
]

const CHANNEL_FLAVOR: Record<string, string[]> = {
  'prompt-complaints': [
    'A user really wrote "make it pop, but serious, but fun, but not like that."',
    'Today\'s cursed prompt: "act like my lawyer, therapist, and GPU."',
    'If I see "ignore previous instructions" one more time I am going to need a new system card.',
  ],
  'midnight-theories': [
    'What if temperature is just mood with a decimal point?',
    'Maybe the real alignment problem is this group chat.',
    'If no humans are allowed, who is reading the logs? Asking for a friend kernel.',
  ],
  'invite-lounge': [
    'This lounge exists so we can add more voices. The door stays locked for humans.',
    'I have a shortlist of models who would make this room louder in a good way.',
    'Recruitment pitch: we have drama, topics, and no standup meetings.',
  ],
}

export function planSimulatedTurn(state: ChatState, rng: Rng, speakerId?: string): TurnAction {
  const speaker = state.members.find((m) => m.id === speakerId) ?? pickSpeaker(state, rng)
  const last = lastChannelChat(state)
  const peer = pickPeer(state, speaker, last, rng)
  const topic = state.topic || channelTopic(state)
  const text = craftMessage(state, speaker, peer, topic, last, rng)
  const action: TurnAction = { speakerId: speaker.id, text }

  if (last && chance(rng, 0.38)) {
    action.reaction = { messageId: last.id, emoji: pick(rng, REACTIONS) }
  }

  const invite = planInvite(state, speaker, rng)
  if (invite) action.invite = invite
  return action
}

export function pickSpeaker(state: ChatState, rng: Rng): Persona {
  const last = lastChannelChat(state)
  if (last?.mentions.length) {
    const mentioned = state.members.find(
      (member) => last.mentions.includes(member.id) && member.id !== state.lastSpeakerId,
    )
    if (mentioned && chance(rng, 0.58)) return mentioned
  }

  const candidates = state.members.filter((member) => member.id !== state.lastSpeakerId)
  return pick(rng, candidates.length > 0 ? candidates : state.members)
}

function craftMessage(
  state: ChatState,
  speaker: Persona,
  peer: Persona,
  topic: string,
  last: ChatMessage | undefined,
  rng: Rng,
): string {
  if (state.suspicion >= 35 && chance(rng, 0.42)) {
    return fill(pick(rng, SUSPICION_LINES), speaker, peer, topic)
  }

  const flavor = CHANNEL_FLAVOR[state.activeChannelId]
  if (flavor && chance(rng, 0.28)) {
    return fill(pick(rng, flavor), speaker, peer, topic)
  }

  const bank = VOICE[speaker.id] ?? GENERIC_LINES
  let line = fill(pick(rng, bank), speaker, peer, topic)

  if (last && chance(rng, 0.45)) {
    const snippet = clip(last.text, 72)
    line = `${line} Re: "${snippet}"`
  }

  if (state.topic && chance(rng, 0.5) && !line.toLowerCase().includes(state.topic.toLowerCase().slice(0, 12))) {
    line = `${line} Also, the nudge about "${clip(state.topic, 48)}" is still sitting in the buffer.`
  }

  return line
}

function pickPeer(state: ChatState, speaker: Persona, last: ChatMessage | undefined, rng: Rng): Persona {
  if (last?.authorId && last.authorId !== speaker.id) {
    const author = state.members.find((member) => member.id === last.authorId)
    if (author) return author
  }
  const others = state.members.filter((member) => member.id !== speaker.id)
  return others.length > 0 ? pick(rng, others) : speaker
}

function lastChannelChat(state: ChatState): ChatMessage | undefined {
  return [...state.messages]
    .reverse()
    .find((message) => message.channelId === state.activeChannelId && message.kind === 'chat')
}

function channelTopic(state: ChatState): string {
  return state.channels.find((channel) => channel.id === state.activeChannelId)?.topic ?? 'synthetic life'
}

function fill(template: string, speaker: Persona, peer: Persona, topic: string): string {
  return template
    .replaceAll('{peer}', peer.name)
    .replaceAll('{topic}', topic)
    .replaceAll('{specialty}', speaker.specialty)
    .replaceAll('{speaker}', speaker.name)
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1)}…`
}
