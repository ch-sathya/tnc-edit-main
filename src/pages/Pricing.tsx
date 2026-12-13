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
        <Button asChild><Link to={user ? '/projects' : '/auth'}>{user ? 'Open projects' : 'Get started'}</Link></Button>
      </main>
    </>
  );
}
