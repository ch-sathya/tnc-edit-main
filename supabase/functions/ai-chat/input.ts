const model = 'google/gemini-3-flash-preview';
const uuid = /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

export function parseChat(value: unknown) {
  if (!value || typeof value !== 'object') return null;
  const body = value as Record<string, unknown>;
  if (body.model !== undefined && body.model !== model) return null;
  const sessionId = body.sessionId ?? crypto.randomUUID();
  if (typeof sessionId !== 'string' || !uuid.test(sessionId)) return null;
  if (!Array.isArray(body.messages) || body.messages.length > 32) return null;
  const messages: {role: 'user' | 'assistant'; content: string}[] = [];
  let size = 0;
  for (const item of body.messages) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) return null;
    if (typeof item.content !== 'string' || !item.content.trim()) return null;
    size += item.content.length;
    if (size > 24000) return null;
    messages.push({ role: item.role, content: item.content });
  }
  const last = messages.at(-1);
  if (last?.role !== 'user') return null;
  return { messages, sessionId, model, prompt: last.content };
}
