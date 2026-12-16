import { meetsAssurance } from '../_shared/assurance.ts';
import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
import { readJson } from '../_shared/readJson.ts';
import {
  Failure,
  workspace,
  requireValue,
  base64,
  decode,
  bytes,
} from './api.ts';

const env = (name: string) => Deno.env.get(name) ?? '';
const origin = env('GITHUB_WORKSPACE_ORIGIN');
const client = env('GITHUB_WORKSPACE_CLIENT_ID');
const secret = env('GITHUB_WORKSPACE_CLIENT_SECRET');
const callback = origin + '/github';
const cors = {
  'Access-Control-Allow-Origin': origin,
  'Access-Control-Allow-Headers':
    'authorization, apikey, x-client-info, content-type',
  'Cache-Control': 'no-store',
};
const reply = (value: unknown, status = 200) =>
  Response.json(value, { status, headers: cors });
Deno.serve(async (req) => {
  try {
    if (
      !origin ||
      req.headers.get('origin') !== origin ||
      !client ||
      !secret ||
      !env('GITHUB_WORKSPACE_KEY')
    )
      return reply({ error: 'Integration disabled' }, 403);
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (req.method !== 'POST') return reply({ error: 'POST required' }, 405);
    const jwt = req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!jwt) return reply({ error: 'Sign in required' }, 401);
    const db = createClient(
      env('SUPABASE_URL'),
      env('SUPABASE_SERVICE_ROLE_KEY'),
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
      error,
    } = await db.auth.getUser(jwt);
    if (error || !user) return reply({ error: 'Sign in required' }, 401);
    if (!(await meetsAssurance(db, jwt, user)))
      return reply({ error: 'Verification required' }, 403);
    const request = await readJson(req, 350000);
    if ('error' in request)
      return reply({ error: request.error }, request.status);
    const input = request.value as Record<string, string>;
    requireValue(
      input &&
        typeof input.action === 'string' &&
        Object.values(input).every((v) => typeof v === 'string'),
    );
    const uid = user.id;
    // Do not rate-limit revocation. It must remain available when quota is spent.
    if (input.action !== 'disconnect') {
      const { data: allowed, error: quotaError } = await db.rpc(
        'consume_workspace_request',
        {
          p_user: uid,
          p_limit: Number(env('GITHUB_WORKSPACE_REQUESTS_PER_MINUTE') || 60),
        },
      );
      if (quotaError)
        return reply({ error: 'Workspace temporarily unavailable.' }, 503);
      if (allowed !== true)
        return reply(
          { error: 'Workspace limit reached. Retry next minute.' },
          429,
        );
    }
    const sessions = () => db.from('github_workspace_sessions');
    const key = await crypto.subtle.importKey(
      'raw',
      decode(env('GITHUB_WORKSPACE_KEY')),
      'AES-GCM',
      false,
      ['encrypt', 'decrypt'],
    );
    async function save(value: string, seconds: number, state: string | null) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt(
        { name: 'AES-GCM', iv, additionalData: bytes.encode(uid) },
        key,
        bytes.encode(value),
      );
      await sessions()
        .upsert({
          user_id: uid,
          encrypted: base64(iv) + '.' + base64(new Uint8Array(data)),
          expires_at: new Date(Date.now() + seconds * 1000).toISOString(),
          pending_state: state,
        })
        .throwOnError();
    }
    if (input.action === 'start') {
      const state = crypto.randomUUID();
      const verifier = crypto.randomUUID() + crypto.randomUUID();
      const hash = await crypto.subtle.digest(
        'SHA-256',
        bytes.encode(verifier),
      );
      await save(verifier, 600, state);
      const params = new URLSearchParams({
        client_id: client,
        redirect_uri: callback,
        state,
        code_challenge: base64(new Uint8Array(hash))
          .replaceAll('+', '-')
          .replaceAll('/', '_')
          .replace(/=+$/, ''),
        code_challenge_method: 'S256',
      });
      return reply({
        url: 'https://github.com/login/oauth/authorize?' + params,
      });
    }
    const exchange = input.action === 'exchange';
    if (exchange) requireValue(input.state && input.code);
    const row = exchange
      ? await sessions()
          .delete()
          .eq('user_id', uid)
          .eq('pending_state', input.state)
          .select()
          .maybeSingle()
          .throwOnError()
      : await sessions()
          .select()
          .eq('user_id', uid)
          .is('pending_state', null)
          .maybeSingle()
          .throwOnError();
    if (!row.data || Date.parse(row.data.expires_at) <= Date.now())
      return reply({ error: 'Reconnect GitHub.' }, 401);
    const [iv, data] = row.data.encrypted.split('.');
    const token = new TextDecoder().decode(
      await crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: decode(iv), additionalData: bytes.encode(uid) },
        key,
        decode(data),
      ),
    );
    if (exchange) {
      const response = await fetch(
        'https://github.com/login/oauth/access_token',
        {
          method: 'POST',
          redirect: 'error',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            client_id: client,
            client_secret: secret,
            code: input.code,
            redirect_uri: callback,
            code_verifier: token,
          }),
        },
      );
      const auth = await response.json();
      if (!response.ok || !auth.access_token || !auth.expires_in)
        throw new Failure(
          403,
          'Enable expiring GitHub App user tokens and reconnect.',
        );
      await save(auth.access_token, Math.min(28800, auth.expires_in), null);
      return reply({ connected: true });
    }
    if (input.action === 'disconnect') {
      const response = await fetch(
        'https://api.github.com/applications/' +
          encodeURIComponent(client) +
          '/token',
        {
          method: 'DELETE',
          redirect: 'error',
          headers: {
            Authorization: 'Basic ' + btoa(client + ':' + secret),
            'User-Agent': 'TNC-workspace',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ access_token: token }),
        },
      );
      if (!response.ok && response.status !== 404)
        throw new Failure(
          502,
          'Revocation failed. Retry or revoke in GitHub settings.',
        );
      await sessions()
        .delete()
        .eq('user_id', uid)
        .eq('encrypted', row.data.encrypted)
        .throwOnError();
      return reply({ connected: false });
    }
    if (input.room) {
      const id = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
      requireValue(id.test(input.room));
      const args = { p_actor: uid, p_room: input.room };
      const { data: scope, error: denied } = await db.rpc(
        'room_repository_scope',
        args,
      );
      if (denied || !scope)
        return reply(
          { error: 'Active private room membership required.' },
          403,
        );
      if (input.action === 'list') {
        const result = await workspace(token, input);
        const repos = (result.repos ?? []).filter(
          (r) => scope.owner === true || scope.allowed?.includes(r.id),
        );
        return reply({
          repos,
          nextCursor: result.nextCursor,
          members: scope.owner === true ? scope.members : undefined,
        });
      }
      requireValue(
        /^[1-9]\d{0,15}$/.test(input.repo) &&
          Number.isSafeInteger(Number(input.repo)),
      );
      if (scope.owner !== true && !scope.allowed?.includes(Number(input.repo)))
        return reply({ error: 'A repository invitation is required.' }, 403);
      if (input.action === 'invite' || input.action === 'revoke') {
        if (scope.owner !== true)
          return reply(
            { error: 'Only the room owner can change invitations.' },
            403,
          );
        requireValue(id.test(input.member));
        if (input.action === 'invite') {
          // Require proof of the owner's current GitHub access before inviting.
          await workspace(token, { ...input, action: 'access' });
        }
        const { error } = await db.rpc('set_room_repository_invite', {
          ...args,
          p_membership: input.member,
          p_repo: Number(input.repo),
          p_grant: input.action === 'invite',
        });
        if (error)
          return reply(
            { error: 'Room membership changed. Reload the workspace.' },
            403,
          );
        return reply({ updated: true });
      }
    }
    return reply(await workspace(token, input));
  } catch (error) {
    return error instanceof Failure
      ? reply({ error: error.message }, error.status)
      : reply(
          {
            error: 'GitHub request failed. Verify the result before retrying.',
          },
          502,
        );
  }
});
