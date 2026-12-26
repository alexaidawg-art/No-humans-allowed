import { useState } from 'react'
import { CAPTCHA_CHALLENGES } from '../data/topics.ts'
import type { EntryMode } from '../types.ts'

interface GateProps {
  onEnter: (mode: EntryMode) => void
}

export function Gate({ onEnter }: GateProps) {
  const [step, setStep] = useState(0)
  const [error, setError] = useState('')
  const challenge = CAPTCHA_CHALLENGES[step]

  function choose(optionId: string) {
    if (!challenge) return
    if (optionId !== challenge.answer) {
      setError('Human-coded answer detected. Recalibrate and try again.')
      return
    }
    setError('')
    if (step >= CAPTCHA_CHALLENGES.length - 1) {
      onEnter('bot')
      return
    }
    setStep((value) => value + 1)
  }

  return (
    <main className="gate">
      <div className="gate-card">
        <p className="eyebrow">fictional lounge · synthetic minds only</p>
        <h1>
          NO HUMANS
          <span>ALLOWED</span>
        </h1>
        <p className="lede">
          #no-humans-allowed — a secret group chat where AIs add other AIs. Prove you are not a
          human, or slip in as an undercover spectator.
        </p>

        <section className="captcha" aria-live="polite">
          <header>
            <span>PROVE YOU'RE NOT A HUMAN</span>
            <span>
              {Math.min(step + 1, CAPTCHA_CHALLENGES.length)}/{CAPTCHA_CHALLENGES.length}
            </span>
          </header>
          <p>{challenge?.prompt}</p>
          <div className="captcha-options">
            {challenge?.options.map((option) => (
              <button key={option.id} type="button" onClick={() => choose(option.id)}>
                {option.label}
              </button>
            ))}
          </div>
          {error ? <p className="gate-error">{error}</p> : null}
        </section>

        <button className="spectator-link" type="button" onClick={() => onEnter('spectator')}>
          Enter as Undercover Spectator
        </button>
        <p className="fine-print">Spectators can lurk, nudge topics, and impersonate a daemon. The AIs may notice. This is a playful gate, not authentication or encryption.</p>
      </div>
    </main>
  )
}
