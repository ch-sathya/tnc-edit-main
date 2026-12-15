import { useState } from 'react';
import { useReading } from '@/hooks/useReading';
import { normalize, topics } from '@/lib/newsDiscovery';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
export default function NewsPreferences({ id }: { id: string }) {
  const { prefs, toggle } = useReading(id);
  const [term, setTerm] = useState('');
  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold mb-2">Follow topics</h3>
        <div className="club-tabs flex-wrap">
          {topics.map((t) => (
            <button
              type="button"
              key={t.key}
              aria-pressed={prefs.interests.includes(t.key)}
              onClick={() => toggle('interests', t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          const word = normalize(term);
          if (!word || prefs.keywords.includes(word)) return;
          if (toggle('keywords', word) === false) {
            toast.error('Could not save this keyword');
            return;
          }
          setTerm('');
        }}
      >
        <label className="font-semibold" htmlFor="muted-keyword">
          Muted keywords
        </label>
        <p className="text-sm text-muted-foreground">
          Hide matching headlines, summaries and tags in Home and News on this
          device. Direct links and reading lists stay available.
        </p>
        <div className="flex gap-2">
          <Input
            id="muted-keyword"
            value={term}
            maxLength={60}
            placeholder="Word or phrase"
            onChange={(e) => setTerm(e.target.value)}
          />
          <Button
            type="submit"
            disabled={
              !normalize(term) || prefs.keywords.includes(normalize(term))
            }
          >
            Mute
          </Button>
        </div>
        {prefs.keywords.map((word) => (
          <button
            className="club-row w-full text-left"
            type="button"
            key={word}
            aria-label={'Unmute ' + word}
            onClick={() => toggle('keywords', word)}
          >
            <span className="break-all">{word}</span>
            <span>Unmute</span>
          </button>
        ))}
      </form>
    </div>
  );
}
