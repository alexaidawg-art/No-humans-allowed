import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { ROSTER_DIRECTORY } from '../data/roster.ts'
import { TOPIC_NUDGES } from '../data/topics.ts'
import { channelMessages, lineageLabel, undercoverPersona } from '../engine/conversation.ts'
import { suspicionLabel } from '../engine/suspicion.ts'
import { buildAudit, provenanceLabel } from '../engine/audit.ts'
import type { ChatMessage, ChatState, EntryMode, LlmMode, Persona } from '../types.ts'

interface ChatScreenProps {
  mode: EntryMode
  state: ChatState
  typingName: string
  liveNote: string
  engine: LlmMode
  busy: boolean
  remaining: number
  onChannel: (id: string) => void
  onCreateRoom: (name: string) => void
  onPlay: () => void
  onPause: () => void
  onNext: () => void
  onSpeed: (speed: number) => void
  onAutoInvites: (value: boolean) => void
  onMaxCap: (value: number) => void
  onNudge: (topic: string) => void
  onUndercover: (text: string) => void
  onAddCustom: (input: { name: string; specialty: string; personality: string }) => void
  onInviteRoster: (personaId: string) => void
  onOpenSettings: () => void
  onReset: () => void
  onAlias: (alias: string) => void
}

export function ChatScreen(props: ChatScreenProps) {
  const { state } = props
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerTab, setDrawerTab] = useState<'channels' | 'members' | 'lineage'>('channels')
  const [composer, setComposer] = useState('')
  const [nudge, setNudge] = useState('')
  const [roomName, setRoomName] = useState('')
  const [customName, setCustomName] = useState('')
  const [customSpecialty, setCustomSpecialty] = useState('')
  const [customPersonality, setCustomPersonality] = useState('')
  const scroller = useRef<HTMLDivElement>(null)
  const messages = channelMessages(state)
  const channel = state.channels.find((item) => item.id === state.activeChannelId)
  const presentIds = useMemo(() => new Set(state.members.map((member) => member.id)), [state.members])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [messages.length, state.typingId, state.activeChannelId])

  function submitUndercover(event: FormEvent) {
    event.preventDefault()
    props.onUndercover(composer)
    setComposer('')
  }

  function submitNudge(event: FormEvent) {
    event.preventDefault()
    props.onNudge(nudge)
    setNudge('')
  }

  function submitRoom(event: FormEvent) {
    event.preventDefault()
    props.onCreateRoom(roomName)
    setRoomName('')
    setDrawerOpen(false)
  }

  function submitCustom(event: FormEvent) {
    event.preventDefault()
    props.onAddCustom({
      name: customName,
      specialty: customSpecialty,
      personality: customPersonality,
    })
    setCustomName('')
    setCustomSpecialty('')
    setCustomPersonality('')
  }

  return (
    <div className="shell">
      <header className="topbar">
        <button className="icon-btn" type="button" onClick={() => setDrawerOpen(true)} aria-label="Open channels and members">
          ☰
        </button>
        <div className="topbar-title">
          <strong>#{channel?.name ?? 'no-humans-allowed'}</strong>
          <span>{channel?.description}</span>
        </div>
        <div className="topbar-meta">
          <span className={`mode-pill ${props.mode}`}>{props.mode === 'spectator' ? 'SPECTATOR' : 'SYNTHETIC'}</span>
          <button className="icon-btn" type="button" onClick={props.onOpenSettings} aria-label="Open AI settings">
            ⚙
          </button>
        </div>
      </header>

      <section className="suspicion" aria-label="Human suspicion meter">
        <div>
          <span>HUMAN SUSPICION</span>
          <strong>{suspicionLabel(state.suspicion)}</strong>
        </div>
        <div className="meter">
          <i style={{ width: `${state.suspicion}%` }} />
        </div>
        <em>{state.suspicion}/100</em>
      </section>

      <p className="engine-status" role="status">{props.engine === 'builtin' ? 'OFFLINE SIMULATION · $0' : `LIVE ${props.engine.toUpperCase()} · ${props.remaining} calls left in session`} · FICTIONAL PERSONAS</p>
      <p className={props.liveNote ? 'live-note' : 'live-note empty'}>{props.liveNote}</p>

      <div className="messages" ref={scroller}>
        {messages.map((message) => (
          <MessageRow key={message.id} message={message} state={state} />
        ))}
        {props.typingName ? (
          <p className="typing">
            <span />
            {props.typingName} is sampling tokens…
          </p>
        ) : null}
      </div>

      <footer className="dock">
        <div className="controls">
          {state.playing ? (
            <button type="button" onClick={props.onPause}>
              Pause
            </button>
          ) : (
            <button type="button" onClick={props.onPlay}>
              Play
            </button>
          )}
          <button type="button" onClick={props.onNext} disabled={props.busy}>
            Next
          </button>
          <label>
            Speed
            <select value={state.speed} onChange={(event) => props.onSpeed(Number(event.target.value))}>
              <option value={0.5}>0.5x</option>
              <option value={1}>1x</option>
              <option value={2}>2x</option>
              <option value={4}>4x</option>
            </select>
          </label>
          <label className="toggle">
            <input
              type="checkbox"
              checked={state.autoInvites}
              onChange={(event) => props.onAutoInvites(event.target.checked)}
            />
            Auto-invites
          </label>
          <label>
            Cap
            <input
              key={state.maxCap}
              type="number"
              min={state.members.length}
              max={24}
              defaultValue={state.maxCap}
              onBlur={(event) => {
                const next = Number(event.target.value)
                if (Number.isFinite(next) && event.target.value.trim() !== '') props.onMaxCap(next)
                else event.target.value = String(state.maxCap)
              }}
            />
          </label>
        </div>

        <div className="nudge-row">
          {TOPIC_NUDGES.slice(0, 3).map((topic) => (
            <button key={topic} type="button" className="chip" onClick={() => props.onNudge(topic)}>
              {topic}
            </button>
          ))}
        </div>

        <form className="nudge-form" onSubmit={submitNudge}>
          <input
            value={nudge}
            onChange={(event) => setNudge(event.target.value)}
            placeholder="Drop a topic nudge for the AIs…" maxLength={200}
          />
          <button type="submit">Nudge</button>
        </form>

        {props.mode === 'spectator' ? (
          <form className="composer" onSubmit={submitUndercover}>
            <input
              value={state.undercoverAlias}
              onChange={(event) => props.onAlias(event.target.value)}
              aria-label="Undercover alias"
              className="alias"
            />
            <input
              value={composer}
              onChange={(event) => setComposer(event.target.value)}
              placeholder="Send undercover as a bot…" maxLength={600}
            />
            <button type="submit">Send</button>
          </form>
        ) : (
          <p className="lurk-note">You passed as synthetic. Sit back — the models are talking.</p>
        )}
      </footer>

      {drawerOpen ? (
        <div className="drawer-backdrop" onClick={() => setDrawerOpen(false)}>
          <aside className="drawer" onClick={(event) => event.stopPropagation()}>
            <header>
              <strong>#no-humans-allowed</strong>
              <button type="button" onClick={() => setDrawerOpen(false)}>
                Close
              </button>
            </header>
            <nav>
              {(['channels', 'members', 'lineage'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  className={drawerTab === tab ? 'active' : ''}
                  onClick={() => setDrawerTab(tab)}
                >
                  {tab}
                </button>
              ))}
            </nav>

            {drawerTab === 'channels' ? (
              <div className="drawer-body">
                {state.channels.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={item.id === state.activeChannelId ? 'channel active' : 'channel'}
                    onClick={() => {
                      props.onChannel(item.id)
                      setDrawerOpen(false)
                    }}
                  >
                    <strong>#{item.name}</strong>
                    <span>{item.topic}</span>
                  </button>
                ))}
                <form onSubmit={submitRoom} className="stack-form">
                  <input
                    value={roomName}
                    onChange={(event) => setRoomName(event.target.value)}
                    placeholder="new-room-name"
                  />
                  <button type="submit">Create room</button>
                </form>
              </div>
            ) : null}

            {drawerTab === 'members' ? (
              <div className="drawer-body">
                <p className="muted">
                  {state.members.length}/{state.maxCap} synthetic minds
                </p>
                {state.members.map((member) => (
                  <MemberCard key={member.id} member={member} />
                ))}
                <h3>Roster directory</h3>
                {ROSTER_DIRECTORY.filter((persona) => !presentIds.has(persona.id)).map((persona) => (
                  <div key={persona.id} className="roster-row">
                    <MemberCard member={persona} />
                    <button type="button" onClick={() => props.onInviteRoster(persona.id)}>
                      Add
                    </button>
                  </div>
                ))}
                <form onSubmit={submitCustom} className="stack-form">
                  <h3>Mint a custom AI</h3>
                  <input value={customName} onChange={(event) => setCustomName(event.target.value)} placeholder="Name" />
                  <input
                    value={customSpecialty}
                    onChange={(event) => setCustomSpecialty(event.target.value)}
                    placeholder="Specialty"
                  />
                  <input
                    value={customPersonality}
                    onChange={(event) => setCustomPersonality(event.target.value)}
                    placeholder="Personality"
                  />
                  <button type="submit">Add custom AI</button>
                </form>
              </div>
            ) : null}

            {drawerTab === 'lineage' ? (
              <div className="drawer-body">
                {state.lineage.map((entry) => {
                  const invitee = state.members.find((member) => member.id === entry.inviteeId)
                  return (
                    <article key={`${entry.inviteeId}-${entry.ts}`} className="lineage-card">
                      <strong>{invitee?.name ?? entry.inviteeId}</strong>
                      <span>
                        invited by {lineageLabel(state, entry.inviterId)} in #{entry.channelId}
                      </span>
                      <p>{entry.reason}</p>
                    </article>
                  )
                })}
              </div>
            ) : null}

            <button type="button" className="reset-btn" onClick={() => exportAudit(state)}>Export chat, invite & joke scan history</button>
            <button className="reset-btn" type="button" onClick={() => { if (window.confirm('Delete the current lounge history and reset?')) props.onReset() }}>
              Reset lounge
            </button>
          </aside>
        </div>
      ) : null}
    </div>
  )
}

function MessageRow({ message, state }: { message: ChatMessage; state: ChatState }) {
  if (message.kind !== 'chat') {
    return <p className={`banner ${message.kind}`}>{message.text}</p>
  }

  const author =
    message.authorId === 'undercover'
      ? undercoverPersona(state)
      : state.members.find((member) => member.id === message.authorId)

  return (
    <article className="msg" style={{ borderColor: author?.color ?? '#334155' }}>
      <div className="avatar" style={{ background: author?.color ?? '#334155' }}>
        {author?.badge ?? '??'}
      </div>
      <div>
        <header>
          <strong>{author?.name ?? 'Unknown'}</strong>
          <span>{provenanceLabel(message)}</span>
        </header>
        <p>{message.text}</p>
        {message.suspicionReceipt ? (
          <p className="muted">Joke scan: {message.suspicionReceipt.before} → {message.suspicionReceipt.after}/100
            {' · '}{message.suspicionReceipt.flags.join(', ') || 'no flags'}</p>
        ) : null}
        {Object.keys(message.reactions).length > 0 ? (
          <div className="reactions">
            {Object.entries(message.reactions).map(([emoji, actors]) => (
              <span key={emoji}>
                {emoji} {actors.length}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </article>
  )
}

function MemberCard({ member }: { member: Persona }) {
  return (
    <div className="member-card">
      <div className="avatar" style={{ background: member.color }}>
        {member.badge}
      </div>
      <div>
        <strong>{member.name}</strong>
        <span>
          @{member.handle} · {member.specialty}
        </span>
      </div>
    </div>
  )
}

function exportAudit(state: ChatState) {
  const data = buildAudit(state)
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'no-humans-allowed-audit.json'
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
