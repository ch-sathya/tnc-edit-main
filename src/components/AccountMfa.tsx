import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import PageLoader from './PageLoader';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { toast } from 'sonner';

const mfa = supabase.auth.mfa;
async function factors() {
  const { data, error } = await mfa.listFactors();
  if (error) throw error;
  return data;
}

function VerifyCode({
  factorId,
  done,
  label = 'Verify code',
}: {
  factorId: string;
  done: () => Promise<void>;
  label?: string;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <form
      className="space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || !/^\d{6}$/.test(code)) return;
        setBusy(true);
        setError(false);
        try {
          const result = await mfa.challengeAndVerify({ factorId, code });
          if (result.error) throw result.error;
          await done();
        } catch {
          setError(true);
        } finally {
          setCode('');
          setBusy(false);
        }
      }}
    >
      <label className="block text-sm">
        Authenticator code
        <Input
          className="mt-2 text-lg tracking-widest font-mono"
          autoComplete="one-time-code"
          value={code}
          onChange={(e) =>
            setCode(e.target.value.replace(/\D/g, '').slice(0, 6))
          }
          inputMode="numeric"
          required
        />
      </label>
      {error && (
        <p role="alert" className="text-sm">
          Could not verify. Check your connection and try a fresh code.
        </p>
      )}
      <Button disabled={busy || code.length !== 6} type="submit">
        {busy ? 'Verifying…' : label}
      </Button>
    </form>
  );
}

export function AccountGate({ children }: { children: ReactNode }) {
  const { user, loading, signOut } = useAuth();
  const [chosen, setChosen] = useState('');
  const assurance = useQuery({
    queryKey: [
      'auth-assurance',
      user?.id,
      user?.last_sign_in_at,
      user?.factors?.map((f) => [f.id, f.status]),
    ],
    enabled: !!user,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
    queryFn: async () => {
      const list = await factors();
      if (!list.all.some((f) => f.status === 'verified'))
        return { passed: true, options: [] };
      const { data, error } = await mfa.getAuthenticatorAssuranceLevel();
      if (error) throw error;
      return { passed: data.currentLevel === 'aal2', options: list.totp };
    },
  });
  if (loading || (user && assurance.isLoading)) return <PageLoader session />;
  if (!user || assurance.data?.passed) return children;
  const options = assurance.data?.options ?? [];
  const selected = options.find((f) => f.id === chosen) ?? options[0];
  return (
    <main className="tnc-access min-h-screen grid place-items-center p-4">
      <section className="club-box w-full max-w-sm space-y-4">
        <span className="club-label">The Night Club</span>
        <h1 className="text-2xl font-semibold">Verify your sign-in</h1>
        {selected ? (
          <>
            {options.length > 1 && (
              <select
                aria-label="Authenticator"
                value={selected.id}
                onChange={(e) => setChosen(e.target.value)}
                className="bg-background p-2 border rounded"
              >
                {options.map((o, i) => (
                  <option key={o.id} value={o.id}>
                    {o.friendly_name || 'Authenticator ' + (i + 1)}
                  </option>
                ))}
              </select>
            )}
            <VerifyCode
              key={selected.id}
              factorId={selected.id}
              done={async () => {
                await assurance.refetch();
              }}
            />
          </>
        ) : (
          <>
            <p role="alert">
              Could not check your authenticator. Try again or contact support.
            </p>
            <Button onClick={() => assurance.refetch()}>Retry</Button>
          </>
        )}
        <Button variant="outline" onClick={() => void signOut()}>
          Sign out
        </Button>
      </section>
    </main>
  );
}

export function AccountMfa({ id }: { id: string }) {
  const list = useQuery({
    queryKey: ['authenticators', id],
    queryFn: factors,
    retry: false,
    gcTime: 0,
  });
  const [setup, setSetup] = useState<{
    id: string;
    qr: string;
    secret: string;
  } | null>(null);
  const [removing, setRemoving] = useState('');
  const [busy, setBusy] = useState(false);
  async function begin() {
    setBusy(true);
    try {
      const { data, error } = await mfa.enroll({
        factorType: 'totp',
        issuer: 'The Night Club',
      });
      if (error) throw error;
      setSetup({
        id: data.id,
        qr: data.totp.qr_code,
        secret: data.totp.secret,
      });
    } catch {
      toast.error('Authenticator setup could not start. Please try again.');
    } finally {
      setBusy(false);
    }
  }
  async function remove(factorId: string) {
    setBusy(true);
    try {
      const { error } = await mfa.unenroll({ factorId });
      if (error) throw error;
      setRemoving('');
      setSetup(null);
      await list.refetch();
    } catch {
      toast.error('Could not remove authenticator. Please retry.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="club-box space-y-4">
      <h2 className="font-semibold text-xl">Two-step verification</h2>
      <p className="text-sm text-muted-foreground">
        Use an authenticator app when signing in. Keep a secure backup of your
        authenticator before enabling it.
      </p>
      {list.isError ? (
        <Button onClick={() => list.refetch()}>
          Retry authenticator check
        </Button>
      ) : list.isLoading ? (
        <p role="status">Checking authenticators…</p>
      ) : setup ? (
        <div className="space-y-3">
          <p>
            Scan this code in your authenticator app, then enter the six digits
            it shows.
          </p>
          <img
            className="p-3 bg-white rounded-lg"
            width="200"
            height="200"
            src={setup.qr}
            alt="Authenticator setup QR code"
          />
          <details>
            <summary>Enter setup key manually</summary>
            <code className="break-all">{setup.secret}</code>
          </details>
          <VerifyCode
            factorId={setup.id}
            done={async () => {
              setSetup(null);
              await list.refetch();
              toast.success('Authenticator enabled');
            }}
          />
          <Button
            disabled={busy}
            variant="outline"
            onClick={() => remove(setup.id)}
          >
            Cancel setup
          </Button>
        </div>
      ) : (
        <>
          {list.data?.totp.map((factor, i) => (
            <div key={factor.id} className="space-y-2">
              <p>
                {factor.friendly_name || 'Authenticator ' + (i + 1)} · Verified
              </p>
              {removing === factor.id ? (
                <>
                  <VerifyCode
                    factorId={factor.id}
                    label="Verify and remove"
                    done={() => remove(factor.id)}
                  />
                  <Button variant="ghost" onClick={() => setRemoving('')}>
                    Cancel
                  </Button>
                </>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => setRemoving(factor.id)}
                >
                  Remove authenticator
                </Button>
              )}
            </div>
          ))}
          {list.data?.all
            .filter(
              (f) => f.factor_type === 'totp' && f.status === 'unverified',
            )
            .map((f) => (
              <Button
                key={f.id}
                variant="outline"
                disabled={busy}
                onClick={() => remove(f.id)}
              >
                Discard unfinished setup
              </Button>
            ))}
          {!list.data?.totp.length && (
            <Button onClick={begin} disabled={busy}>
              Set up authenticator
            </Button>
          )}
        </>
      )}
    </section>
  );
}
