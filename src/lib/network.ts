export interface Member {
  user_id: string;
  username: string | null;
  display_name: string | null;
  headline: string | null;
  avatar_url: string | null;
  location: string | null;
  skills: string[] | null;
  is_public: boolean;
}

const clean = (s: string) => s.trim().toLowerCase();

export function suggestMembers(people: Member[], skills: string[], excluded: Set<string>, search: string) {
  const mine = new Set(skills.map(clean).filter(Boolean));
  return people.filter(p => p.is_public && !excluded.has(p.user_id))
    .filter(p => clean([p.display_name, p.username, p.headline, p.location, ...(p.skills ?? [])].join(' ')).includes(clean(search)))
    .map(person => ({
      person,
      shared: [...new Set((person.skills ?? []).map(clean).filter(s => mine.has(s)))],
    }))
    .sort((a, b) => b.shared.length - a.shared.length);
}
