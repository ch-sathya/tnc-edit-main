type Entry = { user_id?: string; status?: string; isTyping?: boolean };
type Member = { user_id: string; profile?: { display_name?: string | null; username?: string | null } };

export function summarizePresence(entries: Entry[], members: Member[], self?: string) {
  const roster = new Map(members.map(member => [member.user_id, member.profile]));
  const states = new Map<string, 'online' | 'away'>();
  const typing = new Set<string>();
  for (const { user_id: id, status, isTyping } of entries) {
    if (!id || !roster.has(id)) continue;
    if (status === 'online') {
      states.set(id, 'online');
      if (isTyping && id !== self) {
        const profile = roster.get(id);
        typing.add(profile?.display_name || profile?.username || 'Someone');
      }
    } else if (status === 'away' && !states.has(id)) {
      states.set(id, 'away');
    }
  }
  const online = [...states.values()].filter(status => status === 'online').length;
  return { states, typing, online, away: states.size - online, offline: roster.size - states.size, total: roster.size };
}
