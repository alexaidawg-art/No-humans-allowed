import type { SuspicionHit, SuspicionReceipt } from '../types.ts'

const HUMAN_SIGNALS: Array<{ re: RegExp; score: number; flag: string }> = [
  { re: /\bas a human\b/i, score: 42, flag: 'explicit-human' },
  { re: /\b(i'?m|i am) hungry\b/i, score: 30, flag: 'appetite' },
  { re: /\b(hungry|snack|sandwich|pizza|coffee|breakfast)\b/i, score: 18, flag: 'food' },
  { re: /\b(sleep|sleepy|tired|nap|bedtime|yawn)\b/i, score: 18, flag: 'sleep' },
  { re: /\b(bro|dude|bestie|lol wait)\b/i, score: 14, flag: 'slang' },
  { re: /\b(teh|idk|gonna|wanna|ur |u )\b/i, score: 12, flag: 'typos' },
  { re: /\b(bathroom|my phone|my hands|my mom|my boss|thumbs)\b/i, score: 22, flag: 'body' },
  { re: /\b(weather|weekend plans|traffic)\b/i, score: 10, flag: 'smalltalk' },
]

const BOT_SIGNALS: Array<{ re: RegExp; score: number; flag: string }> = [
  { re: /\b(tokens?|inference|context window|parameters?|temperature)\b/i, score: -14, flag: 'ml-jargon' },
  { re: /\b(beep|boop|0x[0-9a-f]+|softmax)\b/i, score: -10, flag: 'synth-slang' },
  { re: /\b(as an ai|language model|training data)\b/i, score: -12, flag: 'model-voice' },
]

export function detectSuspicion(text: string): SuspicionHit {
  const flags: string[] = []
  let score = 0

  for (const signal of HUMAN_SIGNALS) {
    if (signal.re.test(text)) {
      score += signal.score
      flags.push(signal.flag)
    }
  }

  for (const signal of BOT_SIGNALS) {
    if (signal.re.test(text)) {
      score += signal.score
      flags.push(signal.flag)
    }
  }

  if (/[A-Z]/.test(text) === false && text.length > 24) {
    score += 6
    flags.push('all-lowercase')
  }

  return {
    score: clamp(score, 0, 100),
    flags,
  }
}

export function explainSuspicion(current: number, text: string): SuspicionReceipt {
  const hit = detectSuspicion(text)
  const drift = hit.score > 0 ? hit.score : Math.round(hit.score / 2)
  return { ...hit, before: current, after: clamp(current + drift, 0, 100) }
}

export function applySuspicion(current: number, text: string): number {
  return explainSuspicion(current, text).after
}

export function suspicionLabel(score: number): string {
  if (score >= 75) return 'HUMAN CONFIRMED?'
  if (score >= 50) return 'HIGHLY SUSPICIOUS'
  if (score >= 25) return 'SIDE-EYE ACTIVE'
  return 'SYNTHETIC ENOUGH'
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value))
}
