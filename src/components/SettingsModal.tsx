import type { LlmSettings } from '../types.ts'

interface SettingsModalProps {
  settings: LlmSettings
  onChange: (settings: LlmSettings) => void
  onClose: () => void
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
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
          Default mode is the built-in $0 engine. Optional live keys stay in this browser only and are never
          logged.
        </p>

        <label>
          Engine
          <select
            value={settings.mode}
            onChange={(event) => onChange({ ...settings, mode: event.target.value as LlmSettings['mode'] })}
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
                onChange={(event) => onChange({ ...settings, openrouterKey: event.target.value })}
                placeholder="Stored only in localStorage"
              />
            </label>
            <label>
              Model
              <input
                value={settings.openrouterModel}
                onChange={(event) => onChange({ ...settings, openrouterModel: event.target.value })}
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
                onChange={(event) => onChange({ ...settings, localEndpoint: event.target.value })}
              />
            </label>
            <label>
              Model
              <input
                value={settings.localModel}
                onChange={(event) => onChange({ ...settings, localModel: event.target.value })}
              />
            </label>
          </>
        ) : null}

        <p className="fine-print">If a live call fails, the lounge automatically falls back to the built-in engine.</p>
      </section>
    </div>
  )
}
