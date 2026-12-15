// Match literal input and report UTF-16 columns, as expected by Monaco.
export function workspaceMatches(
  content: string,
  term: string,
  matchCase: boolean,
  wholeWord: boolean,
  limit = 100,
) {
  const matches: { line: number; column: number; text: string }[] = [];
  if (!term || limit <= 0) return matches;
  const needle = matchCase ? term : term.toLowerCase();
  const word = /[\p{Letter}\p{Number}_$]/u;
  const lines = content.split('\n');
  for (let n = 0; n < lines.length; n++) {
    const text = lines[n];
    const source = matchCase ? text : text.toLowerCase();
    let column = source.indexOf(needle);
    while (column !== -1) {
      if (
        !wholeWord ||
        (!word.test(text[column - 1] || '') &&
          !word.test(text[column + needle.length] || ''))
      ) {
        matches.push({
          line: n + 1,
          column: column + 1,
          text: text.slice(Math.max(0, column - 32), column + 80),
        });
        if (matches.length === limit) return matches;
      }
      column = source.indexOf(needle, column + needle.length);
    }
  }
  return matches;
}
