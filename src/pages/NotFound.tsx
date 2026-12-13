import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background px-6 text-center text-foreground">
      <div className="space-y-5">
        <img className="mx-auto" src="/favicon.svg" alt="" width={56} height={56} />
        <p className="text-sm font-medium text-muted-foreground">The Night Club · 404</p>
        <h1 className="text-3xl font-semibold">Page not found</h1>
        <p className="text-muted-foreground">Check the link or head back to the home page.</p>
        <Button asChild><Link to="/">Return home</Link></Button>
      </div>
    </main>
  );
}
