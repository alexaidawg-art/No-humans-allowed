import type { ChatState } from '../types.ts'

export function nextId(state: ChatState, prefix: string, now: number): { id: string; state: ChatState } {
  const seq = state.idSeq + 1
  return {
    id: `${prefix}-${now.toString(36)}-${seq.toString(36)}`,
    state: { ...state, idSeq: seq },
  }
}
