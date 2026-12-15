import { useGroupsForFeed } from '@/hooks/useGroupsForFeed';
import { Link, Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  FolderCode,
  Radio,
  SlidersHorizontal,
  Plus,
} from 'lucide-react';
import Navigation from '@/components/Navigation';
import { ClubFeed } from '@/components/ClubFeed';
import { useAuth } from '@/hooks/useAuth';
import { useReading } from '@/hooks/useReading';
import { supabase } from '@/integrations/supabase/client';

export default function MemberHome() {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <main role="status" className="club-skeleton" aria-label="Loading Home" />
    );
  return user ? (
    <Dashboard key={user.id} id={user.id} />
  ) : (
    <Navigate replace to="/" />
  );
}
function Dashboard({ id }: { id: string }) {
  const groups = useGroupsForFeed(id);
  const { prefs } = useReading(id);
  const profile = useQuery({
    queryKey: ['home-profile', id],
    queryFn: async () =>
      (
        await supabase
          .from('profiles')
          .select('display_name,username')
          .eq('user_id', id)
          .maybeSingle()
          .throwOnError()
      ).data,
  });
  const projects = useQuery({
    queryKey: ['home-projects', id],
    queryFn: async () =>
      (
        await supabase
          .from('projects')
          .select('id,title,updated_at')
          .eq('user_id', id)
          .order('updated_at', { ascending: false })
          .throwOnError()
      ).data,
  });
  const rooms = useQuery({
    queryKey: ['home-rooms', id],
    queryFn: async () => {
      const { data } = await supabase
        .from('room_participants')
        .select('room_id')
        .eq('user_id', id)
        .throwOnError();
      if (!data.length) return [];
      return (
        await supabase
          .from('collaboration_rooms')
          .select('id,name,updated_at')
          .in(
            'id',
            data.map((r) => r.room_id),
          )
          .throwOnError()
      ).data;
    },
  });
  const work = [
    ...(projects.data ?? []).map((p) => ({
      url: '/editor/' + p.id,
      title: p.title,
      date: p.updated_at,
      room: false,
    })),
    ...(rooms.data ?? []).map((r) => ({
      url: '/collaborate/' + r.id,
      title: r.name,
      date: r.updated_at,
      room: true,
    })),
  ];
  const position = (url: string) =>
    prefs.recent.includes(url) ? prefs.recent.indexOf(url) : Infinity;
  work.sort(
    (a, b) =>
      position(a.url) - position(b.url) ||
      Date.parse(b.date) - Date.parse(a.date),
  );
  const name = profile.data?.display_name || profile.data?.username;
  return (
    <>
      <Navigation />
      <main className="club-main">
        <div className="club-hero">
          <div>
            <span className="club-label">Your workspace</span>
            <h1>Welcome back{name ? ', ' + name : ''}</h1>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Link
              className="club-primary"
              style={{
                background: 'transparent',
                color: 'inherit',
                border: '1px solid hsl(var(--border))',
              }}
              to="/portfolio"
              state={{ compose: true }}
            >
              <Plus size={16} /> Add project
            </Link>
            <Link
              className="club-primary"
              to="/collaborate"
              state={{ compose: true }}
            >
              <Plus size={16} />
              Start a room
            </Link>
          </div>
        </div>
        <h2 className="font-semibold mb-3">Continue working</h2>
        <div className="grid gap-3 sm:grid-cols-3 mb-8">
          {[projects, rooms].map((q, n) =>
            q.isError ? (
              <button
                key={n}
                className="club-box"
                onClick={() => void q.refetch()}
              >
                Retry {n ? 'rooms' : 'projects'}
              </button>
            ) : q.isLoading ? (
              <div key={n} className="club-skeleton" />
            ) : null,
          )}
          {work.slice(0, 3).map((w) => (
            <Link key={w.url} to={w.url} className="club-box min-w-0">
              <span className="flex gap-2 items-center text-xs text-muted-foreground">
                {w.room ? <Radio size={16} /> : <FolderCode size={16} />}
                {w.room ? 'Room' : 'Project'}
                <ArrowUpRight className="ml-auto" size={16} />
              </span>
              <strong className="block mt-3 truncate">{w.title}</strong>
            </Link>
          ))}
          {!work.length && !projects.isLoading && !rooms.isLoading && (
            <Link
              className="club-box sm:col-span-3"
              to="/portfolio"
              state={{ compose: true }}
            >
              Add a project to your portfolio to start coding →
            </Link>
          )}
        </div>
        <div className="club-grid">
          <ClubFeed id={id} />
          <aside className="space-y-4">
            <details className="club-box" open>
              <summary className="font-semibold mb-3 cursor-pointer">
                Your shortcuts
              </summary>
              {import.meta.env.VITE_GITHUB_WORKSPACE === 'true' && (
                <Link className="club-row" to="/github">
                  GitHub workspace <ArrowUpRight size={16} />
                </Link>
              )}
              <Link className="club-row" to="/portfolio">
                Manage projects <ArrowUpRight size={16} />
              </Link>
              <Link className="club-row" to="/community">
                Join a discussion <ArrowUpRight size={16} />
              </Link>
              <Link className="club-row" to="/connections">
                Connections <ArrowUpRight size={16} />
              </Link>
              <Link className="club-row" to="/settings?tab=appearance">
                Feed preferences <SlidersHorizontal size={16} />
              </Link>
            </details>
            <section className="club-box">
              <h2 className="font-semibold mb-3">Popular communities</h2>
              {groups.data?.slice(0, 5).map((g) => (
                <Link
                  className="club-row"
                  key={g.id}
                  to={'/community?group=' + g.id}
                >
                  {g.name}
                  <span className="text-xs text-muted-foreground">
                    {g.joined ? 'Joined' : g.member_count + ' members'}
                  </span>
                </Link>
              ))}
              <Link className="club-row" to="/community">
                Explore communities →
              </Link>
            </section>
          </aside>
        </div>
      </main>
    </>
  );
}
