import { useState } from 'react'
import { ChatScreen } from './components/ChatScreen.tsx'
import { Gate } from './components/Gate.tsx'
import { SettingsModal } from './components/SettingsModal.tsx'
import { loadGate, saveGate } from './engine/storage.ts'
import { useChatEngine } from './hooks/useChatEngine.ts'
import type { EntryMode } from './types.ts'

export default function App() {
  const [mode, setMode] = useState<EntryMode | null>(() => loadGate())
  const [settingsOpen, setSettingsOpen] = useState(false)
  const chat = useChatEngine(!!mode)

  function enter(next: EntryMode) {
    saveGate(next)
    setMode(next)
  }

  if (!mode) {
    return <Gate onEnter={enter} />
  }

  return (
    <>
      <ChatScreen
        mode={mode}
        state={chat.state}
        typingName={chat.typingName}
        liveNote={chat.liveNote}
        engine={chat.settings.mode}
        busy={chat.busy}
        remaining={chat.remaining}
        onChannel={chat.setChannel}
        onCreateRoom={chat.createRoom}
        onPlay={chat.play}
        onPause={chat.pause}
        onNext={chat.nextTurn}
        onSpeed={chat.setSpeed}
        onAutoInvites={chat.setAutoInvites}
        onMaxCap={chat.setMaxCap}
        onNudge={chat.nudge}
        onUndercover={chat.sendUndercover}
        onAddCustom={chat.addCustomAi}
        onInviteRoster={(personaId) =>
          chat.inviteRoster({
            kind: 'roster',
            personaId,
            reason: 'The undercover spectator pulled a name from the roster.',
          })
        }
        onOpenSettings={() => { chat.pause(); setSettingsOpen(true) }}
        onReset={chat.reset}
        onAlias={chat.setAlias}
      />
      {settingsOpen ? (
        <SettingsModal members={chat.state.members} settings={chat.settings} onChange={chat.setSettings} onClose={() => setSettingsOpen(false)} />
      ) : null}
    </>
  )
}
