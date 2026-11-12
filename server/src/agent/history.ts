/**
 * Repair a Claude Messages history before sending it to the model.
 * If a turn was cut off mid-tool (server restart, interrupt, crash), an assistant message can
 * contain tool_use blocks with no matching tool_result in the next user message, which the API rejects.
 * We add a synthetic "interrupted" result so the conversation stays valid, and drop orphaned results.
 */
const toolUseIds = (m: any): string[] =>
  m?.role === 'assistant' && Array.isArray(m.content) ? m.content.filter((c: any) => c?.type === 'tool_use').map((c: any) => c.id) : [];

export const isToolResults = (m: any) =>
  m?.role === 'user' && Array.isArray(m.content) && m.content.some((c: any) => c?.type === 'tool_result');

/** Drop Gemini-only fields (thought signatures on tool_use blocks) so a Claude call stays valid. */
export function forClaude(history: any[]): any[] {
  return history.map((m) =>
    m?.role === 'assistant' && Array.isArray(m.content) && m.content.some((c: any) => c?._gemini_sig)
      ? { ...m, content: m.content.map((c: any) => (c?._gemini_sig ? (({ _gemini_sig, ...rest }) => rest)(c) : c)) }
      : m,
  );
}

export function repairHistory(input: any[]): any[] {
  const items = [...input];
  const out: any[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (isToolResults(it) && !toolUseIds(out[out.length - 1]).length) {
      // Results with no tool call before them: keep any plain text, drop the results.
      const rest = it.content.filter((c: any) => c?.type !== 'tool_result');
      if (rest.length) out.push({ ...it, content: rest });
      continue;
    }
    out.push(it);
    const ids = toolUseIds(it);
    if (!ids.length) continue;
    const next = items[i + 1];
    const answered = new Set(isToolResults(next) ? next.content.filter((c: any) => c.type === 'tool_result').map((c: any) => c.tool_use_id) : []);
    const missing = ids.filter((id) => !answered.has(id));
    if (!missing.length) continue;
    const synthetic = missing.map((id) => ({
      type: 'tool_result',
      tool_use_id: id,
      is_error: true,
      content: 'This tool call was interrupted before it finished (the run was stopped or restarted). Its result is unknown; check the current state before retrying.',
    }));
    if (isToolResults(next)) items[i + 1] = { ...next, content: [...next.content, ...synthetic] };
    else out.push({ role: 'user', content: synthetic });
  }
  // The API needs the conversation to start with a user message.
  while (out.length && out[0].role !== 'user') out.shift();
  return out;
}
