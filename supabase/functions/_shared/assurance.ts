import type { SupabaseClient, User } from 'npm:@supabase/supabase-js@2.120.0';

// Pass the user returned by Auth.getUser for the same request, never client data.
export async function meetsAssurance(
  client: SupabaseClient,
  jwt: string,
  user: User,
) {
  if (!user.factors?.some((f) => f.status === 'verified')) return true;
  const { data, error } = await client.auth.getClaims(jwt);
  return !error && data?.claims.sub === user.id && data.claims.aal === 'aal2';
}
