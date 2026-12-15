import NewsPreferences from './NewsPreferences';
import { useReading } from '@/hooks/useReading';
import { Switch } from '@/components/ui/switch';

export default function ReadingSettings({ id }: { id: string }) {
  const { prefs, update, toggle } = useReading(id);
  return (
    <section className="club-box space-y-4">
      <h2 className="font-semibold text-xl">Feed preferences</h2>
      <p className="text-sm text-muted-foreground">
        Saved for your account on this device.
      </p>
      <label className="club-row">
        Prioritize joined groups and interests
        <Switch
          checked={prefs.personalized}
          onCheckedChange={(personalized) => update({ personalized })}
        />
      </label>
      <label className="club-row">
        Compact posts and stories
        <Switch
          checked={prefs.compact}
          onCheckedChange={(compact) => update({ compact })}
        />
      </label>
      <label className="club-row">
        Remember opened posts and stories
        <Switch
          checked={prefs.trackHistory}
          onCheckedChange={(trackHistory) => update({ trackHistory })}
        />
      </label>
      {prefs.history.length > 0 && (
        <button
          className="underline text-sm"
          onClick={() => update({ history: [] })}
        >
          Clear reading history ({prefs.history.length})
        </button>
      )}
      <h3>Favorite topics</h3>
      <div className="club-tabs flex-wrap">
        {['ai', 'tech', 'software', 'development'].map((t) => (
          <button
            key={t}
            aria-pressed={prefs.interests.includes(t)}
            onClick={() => toggle('interests', t)}
          >
            {t === 'ai' ? 'AI' : t}
          </button>
        ))}
      </div>
      <NewsPreferences id={id}/>
      {(['sources', 'muted'] as const).map((field) => (
        <div key={field}>
          <h3 className="font-medium">
            {field === 'sources' ? 'Followed publishers' : 'Muted publishers'}
          </h3>
          {!prefs[field].length && (
            <p className="text-sm text-muted-foreground">None selected</p>
          )}
          {prefs[field].map((s) => (
            <button
              key={s}
              className="club-row w-full"
              onClick={() => toggle(field, s)}
            >
              {s}
              <span>{field === 'sources' ? 'Unfollow' : 'Unmute'}</span>
            </button>
          ))}
        </div>
      ))}
      <button
        className="text-sm underline"
        onClick={() => update({ recent: [] })}
      >
        Clear recent workspace history
      </button>
    </section>
  );
}
