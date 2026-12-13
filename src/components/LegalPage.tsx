import type { ReactNode } from 'react';
import { Helmet } from 'react-helmet-async';
import { Link, NavLink } from 'react-router-dom';
import Navigation from '@/components/Navigation';
import { contactEmail, informationLinks } from '@/config/information';

interface PageProps {
  title: string;
  updated?: string;
  sections: { heading: string; body: string[] }[];
  children?: ReactNode;
}

export function LegalPage({ title, updated, sections, children }: PageProps) {
  return (
    <>
      <Helmet><title>{title} — The Night Club</title></Helmet>
      <Navigation />
      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-8 sm:py-16">
        <div className="grid items-start gap-10 lg:grid-cols-[1fr_16rem] lg:gap-20">
          <article className="min-w-0 max-w-prose">
            <Link to="/" className="text-sm text-muted-foreground underline underline-offset-4">The Night Club</Link>
            <h1 className="mt-5 text-4xl font-bold tracking-tight sm:text-5xl">{title}</h1>
            {updated && <p className="mt-4 text-sm text-muted-foreground">Last updated {updated}</p>}
            {children}
            {sections.map(({ heading, body }) => (
              <section key={heading} className="mt-9 space-y-3">
                <h2 className="text-xl font-semibold">{heading}</h2>
                {body.map(text => <p key={text} className="leading-7 text-foreground/80">{text}</p>)}
              </section>
            ))}
            <div className="mt-10 border-t pt-6">
              <h2 className="font-semibold">Contact The Night Club</h2>
              <a className="break-all underline underline-offset-4" href={'mailto:' + contactEmail}>{contactEmail}</a>
            </div>
          </article>
          <nav aria-label="About and policies" className="rounded-2xl border bg-card p-4 lg:sticky lg:top-24">
            {informationLinks.map(({ href, label }) => (
              <NavLink key={href} to={href} className="block rounded-lg px-3 py-3 text-sm hover:bg-muted focus-visible:outline aria-[current=page]:bg-muted aria-[current=page]:font-semibold">
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      </main>
    </>
  );
}
