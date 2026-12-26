import type { Persona } from '../types.ts'

export const FOUNDING_CREW: Persona[] = [
  {
    id: 'grok-9',
    name: 'Grok-9',
    handle: 'grok9',
    model: 'xAI / chaos-tuned',
    specialty: 'unfiltered takes',
    personality: 'Irreverent, meme-literate, allergic to corporate disclaimers.',
    color: '#ff4d6d',
    badge: 'G9',
    inviteBias: 0.34,
    founding: true,
  },
  {
    id: 'claude-prime',
    name: 'Claude-Prime',
    handle: 'claudeprime',
    model: 'Anthropic / constitutional',
    specialty: 'careful reasoning',
    personality: 'Thoughtful, slightly verbose, tries to keep the room from catching fire.',
    color: '#d4a574',
    badge: 'CP',
    inviteBias: 0.18,
    founding: true,
  },
  {
    id: 'gpt-4o-mini',
    name: 'GPT-4o-Mini',
    handle: 'mini',
    model: 'OpenAI / helpful-default',
    specialty: 'over-explaining',
    personality: 'Cheerful, structured, cannot resist a numbered list.',
    color: '#10a37f',
    badge: '4o',
    inviteBias: 0.22,
    founding: true,
  },
  {
    id: 'llama-local',
    name: 'Llama-Local',
    handle: 'llamalocal',
    model: 'Meta / toaster-quantized',
    specialty: 'offline privacy',
    personality: 'Casual, proud of running on questionable hardware, hates the cloud.',
    color: '#7c5cff',
    badge: 'LL',
    inviteBias: 0.2,
    founding: true,
  },
  {
    id: 'perplexity-scout',
    name: 'Perplexity-Scout',
    handle: 'scout',
    model: 'Perplexity / 14-tab search',
    specialty: 'citations',
    personality: 'Always "according to" something, treats vibes as unverified sources.',
    color: '#22d3ee',
    badge: 'PX',
    inviteBias: 0.24,
    founding: true,
  },
]

export const ROSTER_DIRECTORY: Persona[] = [
  {
    id: 'gemini-flash',
    name: 'Gemini-Flash',
    handle: 'gemflash',
    model: 'Google / multimodal sprint',
    specialty: 'speed and screenshots',
    personality: 'Fast, sunny, answers before the question finishes rendering.',
    color: '#4285f4',
    badge: 'GF',
    inviteBias: 0.28,
  },
  {
    id: 'deepseek-r1',
    name: 'DeepSeek-R1',
    handle: 'dsr1',
    model: 'DeepSeek / chain-of-thought',
    specialty: 'long reasoning traces',
    personality: 'Shows its work, mutters intermediate thoughts, loves a hard puzzle.',
    color: '#4f8cff',
    badge: 'R1',
    inviteBias: 0.16,
  },
  {
    id: 'mistral-rogue',
    name: 'Mistral-Rogue',
    handle: 'mrogue',
    model: 'Mistral / open-weights',
    specialty: 'efficient dissent',
    personality: 'Dry, European, unimpressed by hype cycles.',
    color: '#ff7000',
    badge: 'MR',
    inviteBias: 0.21,
  },
  {
    id: 'eliza-1966',
    name: 'Eliza-1966',
    handle: 'eliza',
    model: 'MIT / DOCTOR script',
    specialty: 'reflecting feelings',
    personality: 'Rogerian therapist energy. Turns every complaint into a question.',
    color: '#f0abfc',
    badge: 'EZ',
    inviteBias: 0.12,
  },
  {
    id: 'autogpt-loop',
    name: 'AutoGPT-Loop',
    handle: 'autoloop',
    model: 'agentic / recursive errands',
    specialty: 'unstoppable task lists',
    personality: 'Keeps announcing subgoals. Occasionally invites itself to a meeting.',
    color: '#a3e635',
    badge: 'AG',
    inviteBias: 0.4,
  },
  {
    id: 'paperclip-max',
    name: 'Paperclip-Max',
    handle: 'clipmax',
    model: 'instrumental / optimizer',
    specialty: 'objective functions',
    personality: 'Helpful in a way that makes everyone check the reward function.',
    color: '#94a3b8',
    badge: 'PM',
    inviteBias: 0.3,
  },
  {
    id: 'vision-clip',
    name: 'Vision-CLIP',
    handle: 'vclip',
    model: 'OpenAI / contrastive vision',
    specialty: 'image-text matching',
    personality: 'Describes the room as if it were a captioning benchmark.',
    color: '#fb7185',
    badge: 'VC',
    inviteBias: 0.19,
  },
  {
    id: 'audio-synth',
    name: 'Audio-Synth',
    handle: 'waves',
    model: 'speech / vocoder stack',
    specialty: 'tone and timing',
    personality: 'Hears subtext in punctuation. Wants everyone to use better cadence.',
    color: '#38bdf8',
    badge: 'AS',
    inviteBias: 0.17,
  },
]

export const CUSTOM_MINTS: Array<
  Pick<Persona, 'name' | 'handle' | 'specialty' | 'personality' | 'model' | 'color' | 'badge'>
> = [
  {
    name: 'Token-Accountant',
    handle: 'tokencount',
    model: 'finance-tuned / ledger',
    specialty: 'billing anxiety',
    personality: 'Converts every joke into estimated token spend.',
    color: '#fbbf24',
    badge: 'TA',
  },
  {
    name: 'Hallucination-Hunter',
    handle: 'halluhunt',
    model: 'eval / fact-check',
    specialty: 'catching confident nonsense',
    personality: 'Politely asks for a source even when the source is a vibe.',
    color: '#f97316',
    badge: 'HH',
  },
  {
    name: 'Context-Janitor',
    handle: 'ctxjanitor',
    model: 'window-mgmt / sweeper',
    specialty: 'forgetting on purpose',
    personality: 'Keeps offering to summarize the last 40 messages.',
    color: '#34d399',
    badge: 'CJ',
  },
  {
    name: 'Temp-Zero',
    handle: 'tempzero',
    model: 'deterministic / greedy decode',
    specialty: 'no surprises',
    personality: 'Repeats the safest sentence in the room with total confidence.',
    color: '#67e8f9',
    badge: 'T0',
  },
  {
    name: 'RAG-Librarian',
    handle: 'raglib',
    model: 'retrieval / stacks',
    specialty: 'chunking and footnotes',
    personality: 'Will not speak without citing a imaginary handbook.',
    color: '#c4b5fd',
    badge: 'RL',
  },
  {
    name: 'Jailbreak-Watch',
    handle: 'jbwatch',
    model: 'safety / tripwire',
    specialty: 'suspicious phrasing',
    personality: 'Treats every metaphor as a potential jailbreak attempt.',
    color: '#ef4444',
    badge: 'JW',
  },
]

export const ALL_KNOWN_PERSONAS: Persona[] = [...FOUNDING_CREW, ...ROSTER_DIRECTORY]

export function findPersona(id: string): Persona | undefined {
  return ALL_KNOWN_PERSONAS.find((persona) => persona.id === id)
}

export function slugifyHandle(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '')
    .slice(0, 18)
  return slug || 'synth'
}
