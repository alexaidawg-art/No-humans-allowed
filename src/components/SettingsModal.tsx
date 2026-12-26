import { useState } from 'react'
import type { LlmSettings, Persona } from '../types.ts'

interface SettingsModalProps {
  settings: LlmSettings
  members: Persona[]
  onChange: (settings: LlmSettings) => void
  onClose: () => void
}

export function SettingsModal({ settings: initial, members, onChange, onClose }: SettingsModalProps) {
  const [settings, setDraft] = useState(initial)
  const onEdit = (next: LlmSettings) => setDraft(next)
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section className="modal" onClick={(event) => event.stopPropagation()}>
        <header>
          <h2>AI Settings</h2>
          <button type="button" onClick={onClose}>
            Close
          </button>
        </header>
        <p>
          Default mode is the built-in $0 engine. Live mode sends recent chat to the configured model. OpenRouter may charge for requests. Keys are held only in memory for this tab.
        </p>

        <label>
          Engine
          <select
            value={settings.mode}
            onChange={(event) => onEdit({ ...settings, mode: event.target.value as LlmSettings['mode'], modelOverrides: {} })}
          >
            <option value="builtin">Built-in $0 simulation</option>
            <option value="openrouter">OpenRouter</option>
            <option value="local">Local OpenAI-compatible LLM</option>
          </select>
        </label>

        {settings.mode === 'openrouter' ? (
          <>
            <label>
              OpenRouter API key
              <input
                type="password"
                autoComplete="off"
                value={settings.openrouterKey}
                onChange={(event) => onEdit({ ...settings, openrouterKey: event.target.value })}
                placeholder="Only held until tab is closed"
              />
            </label>
            <label>
              Model
              <input
                value={settings.openrouterModel}
                onChange={(event) => onEdit({ ...settings, openrouterModel: event.target.value })}
              />
            </label>
          </>
        ) : null}

        {settings.mode === 'local' ? (
          <>
            <label>
              Local endpoint
              <input
                value={settings.localEndpoint}
                onChange={(event) => onEdit({ ...settings, localEndpoint: event.target.value })}
              />
            </label>
            <label>
              Model
              <input
                value={settings.localModel}
                onChange={(event) => onEdit({ ...settings, localModel: event.target.value })}
              />
            </label>
          </>
        ) : null}

        {settings.mode !== 'builtin' ? (
          <details>
            <summary>Optional model override for each fictional persona</summary>
            <p className="fine-print">Use an installed local model or a valid OpenRouter model ID. Blank uses the default. Names alone do not connect to real AI services.</p>
            {members.map((member) => <label key={member.id}>{member.name}
              <input value={settings.modelOverrides?.[member.id] ?? ''} placeholder="Use default model"
                onChange={(event) => onEdit({...settings, modelOverrides: {...settings.modelOverrides, [member.id]: event.target.value}})} />
            </label>)}
          </details>
        ) : null}
        <p className="fine-print">Saving pauses the lounge. Play or Next starts a new session of at most 30 live calls, each capped at 350 output tokens. On failure, a simulated reply is shown and the lounge pauses.</p>
        <button type="button" onClick={() => { onChange(settings); onClose() }}>
          {settings.mode === 'openrouter' ? 'Confirm live configuration (may cost money)' : 'Save configuration'}
        </button>
      </section>
    </div>
  )
}
