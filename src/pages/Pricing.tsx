import { Link } from 'react-router-dom';
import Navigation from '@/components/Navigation';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';

export default function Pricing() {
  const { user } = useAuth();
  return (
    <>
      <Navigation />
      <main className="mx-auto max-w-xl px-6 py-24 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">The Night Club</p>
        <h1 className="mt-4 text-4xl font-bold">Free during beta</h1>
        <p className="my-6 text-muted-foreground">
          Create a portfolio, start a project and invite friends to code together.
          No payment details required.
        </p>
        <section className="mb-8 rounded-xl border bg-card p-5 text-left" aria-labelledby="beta-limits">
          <h2 id="beta-limits" className="font-semibold">AI usage during beta</h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Each successful AI chat response uses one credit. When your balance reaches zero,
            you can keep editing projects and collaborating. Paid top-ups are unavailable during beta.
          </p>
        </section>
        <Button asChild><Link to={user ? '/projects' : '/auth'}>{user ? 'Open projects' : 'Get started'}</Link></Button>
      </main>
    </>
  );
}
