import { meetsAssurance } from '../_shared/assurance.ts';
import { readJson } from '../_shared/readJson.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { parseChat } from './input.ts';

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Cache-Control': 'no-store',
};
const fail = (status: number, error: string) => Response.json({ error }, { status, headers });

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response(null, { headers });
  if (req.method !== 'POST') return fail(405, 'POST required');
  const auth = req.headers.get('authorization');
  if (!auth?.startsWith('Bearer ')) return fail(401, 'Unauthorized');
  const requestId = crypto.randomUUID();
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const client = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!);
    const { data: { user }, error } = await client.auth.getUser(auth.slice(7));
    if (error || !user) return fail(401, 'Unauthorized');
    if (!await meetsAssurance(client, auth.slice(7), user)) return fail(403, 'Verification required');
    const payload = await readJson(req, 128000);
    if (payload.status !== 200) return fail(payload.status, payload.error);
    const chat = parseChat(payload.value);
    if (!chat) return fail(400, 'Invalid chat request');
    const apiKey = Deno.env.get('LOVABLE_API_KEY');
    if (!apiKey) return fail(503, 'AI unavailable');

    // Never forward caller headers to the privileged client.
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const ids = { account_id: user.id, request_id: requestId };
    const start = await admin.rpc('begin_ai_request', ids);
    if (start.error) throw start.error;
    if (start.data === 'empty') return fail(402, 'No credits remaining');
    if (start.data !== 'ready') return fail(429, 'Please wait before trying again');
    const response = await fetch('https://ai.gateway.lovable.dev/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(40000),
      body: JSON.stringify({
        model: chat.model, max_tokens: 4096,
        messages: [{ role: 'system', content: 'You are a coding assistant for The Night Club. Provide clear, secure code and concise explanations.' }, ...chat.messages],
      }),
    });
    if (!response.ok) {
      console.error('AI provider failed', requestId, response.status);
      return fail(502, 'AI service unavailable');
    }
    const data = await response.json();
    const reply = data.choices?.[0]?.message?.content;
    if (typeof reply !== 'string' || !reply.trim()) return fail(502, 'No answer received');
    const tokens = data.usage?.total_tokens ?? 0;
    const result = await admin.rpc('finish_ai_request', {
      ...ids, chat_id: chat.sessionId, prompt: chat.prompt, reply,
      model_name: chat.model, token_count: tokens,
    });
    if (result.error || typeof result.data !== 'number') throw new Error();
    return Response.json({ message: reply, session_id: chat.sessionId,
      credits_remaining: result.data, tokens_used: tokens }, { headers });
  } catch {
    console.error('AI request failed', requestId);
    return fail(503, 'Request could not be completed. Try again in a minute.');
  }
});
