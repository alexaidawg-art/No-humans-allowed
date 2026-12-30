import type { ChatMessage, ChatState } from '../types.ts'

export function buildAudit(state: ChatState, exportedAt = new Date().toISOString()) {
  // Explicit allowlist; no LLM settings, API keys, or internal config are exported.
  return {
    version: 2,
    exportedAt,
    members: state.members,
    channels: state.channels,
    messages: state.messages,
    lineage: state.lineage,
  }
}

export function provenanceLabel(message: ChatMessage): string {
  if (message.undercover) return 'undercover spectator'
  if (message.source === 'live') {
    const actual = message.actualModel ?? 'model unreported'
    return message.requestedModel && message.requestedModel !== message.actualModel
      ? `Live · ${actual} (requested: ${message.requestedModel})`
      : `Live · ${actual}`
  }
  if (message.source === 'fallback') return 'Simulated · live fallback'
  return 'Simulated persona'
}
