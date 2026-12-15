import { Bookmark, EyeOff } from 'lucide-react';
import { useReading } from '@/hooks/useReading';
import { toast } from 'sonner';
export default function ReadingActions({
  id,
  url,
}: {
  id: string;
  url: string;
}) {
  const { prefs, toggle } = useReading(id);
  const saved = prefs.saved.includes(url),
    hidden = prefs.hidden.includes(url);
  const change = (field: 'saved' | 'hidden') => {
    if (toggle(field, url) === false)
      toast.error('Browser storage unavailable');
    else if (field === 'hidden' && !hidden)
      toast.success('Hidden from feeds. Restore it in Hidden.');
  };
  return (
    <>
      <button
        type="button"
        aria-pressed={saved}
        onClick={(e) => {
          e.stopPropagation();
          change('saved');
        }}
      >
        <Bookmark size={15} />
        {saved ? 'Saved' : 'Save'}
      </button>
      <button
        type="button"
        aria-pressed={hidden}
        onClick={(e) => {
          e.stopPropagation();
          change('hidden');
        }}
      >
        <EyeOff size={15} />
        {hidden ? 'Unhide' : 'Hide'}
      </button>
    </>
  );
}
