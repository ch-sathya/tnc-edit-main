import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useToast } from '@/hooks/use-toast';
import { suggestMembers } from '@/lib/network';
import { Button } from './ui/button';
import { Avatar, AvatarImage, AvatarFallback } from './ui/avatar';
import { Input } from './ui/input';
import { FeedPlaceholder } from './PageLoader';

export function DiscoverPeople({ id, excluded, refresh }: {
  id: string; excluded: string[]; refresh: () => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [sending, setSending] = useState('');
  const [count, setCount] = useState(6);
  const { toast } = useToast();
  const query = useQuery({
    queryKey: ['discover-people', id],
    queryFn: async () => {
      const [me, people] = await Promise.all([
        supabase.from('profiles').select('skills').eq('user_id', id).maybeSingle().throwOnError(),
        supabase.from('profiles').select('user_id,username,display_name,avatar_url,headline,location,skills,is_public')
          .eq('is_public', true).neq('user_id', id).order('updated_at', { ascending: false }).limit(150).throwOnError(),
      ]);
      return { skills: me.data?.skills ?? [], people: people.data };
    },
  });
  async function invite(target: string) {
    setSending(target);
    try {
      await supabase.from('user_connections').insert({
        requester_id: id, addressee_id: target, status: 'pending',
      }).throwOnError();
      toast({ title: 'Invitation sent' });
      await refresh();
    } catch {
      toast({ title: 'Could not send invitation. Check your requests and try again.', variant: 'destructive' });
    } finally {
      setSending('');
    }
  }
  if (query.isError) return <Button onClick={() => query.refetch()}>Retry suggestions</Button>;
  if (!query.data) return <FeedPlaceholder label="Finding people" />;
  const matches = suggestMembers(query.data.people, query.data.skills, new Set([id, ...excluded]), search);
  return <section className="space-y-4">
    <h2 className="text-xl font-semibold">People you may know</h2>
    <p className="text-sm text-muted-foreground">Recently updated public profiles, ranked by skills you share.</p>
    <Input type="search" aria-label="Filter suggestions" placeholder="Name, skill, headline or location"
      value={search} onChange={e => { setSearch(e.target.value); setCount(6); }} />
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {matches.slice(0, count).map(({ person, shared }) => {
        const name = person.display_name || person.username || 'Member';
        return <article key={person.user_id} className="club-box flex flex-col items-center text-center gap-2 min-w-0">
          <Link className="max-w-full hover:underline" to={'/user/' + person.user_id}>
            <Avatar className="size-16 mx-auto mb-3">
              <AvatarImage src={person.avatar_url || undefined} />
              <AvatarFallback>{name[0].toUpperCase()}</AvatarFallback>
            </Avatar>
            <h3 className="font-semibold truncate">{name}</h3>
          </Link>
          <p className="text-sm break-words max-w-full line-clamp-2">{person.headline}</p>
          <p className="text-xs text-muted-foreground line-clamp-1">{person.location}</p>
          {shared.length > 0 && <p className="text-xs rounded-full bg-muted px-3 py-1 break-all">Both use {shared.slice(0, 3).join(', ')}</p>}
          <div className="mt-auto pt-2 w-full">
            <Button className="rounded-full w-full gap-2" disabled={!!sending} onClick={() => invite(person.user_id)}>
              <UserPlus size={16} />{sending === person.user_id ? 'Sending…' : 'Connect'}
            </Button>
          </div>
        </article>;
      })}
    </div>
    {!matches.length && <p>No matching suggestions. Try Find People to search by name.</p>}
    {matches.length > count && <Button variant="outline" onClick={() => setCount(count + 6)}>Show more people</Button>}
  </section>;
}
