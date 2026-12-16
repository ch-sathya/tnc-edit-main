export class Failure extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function requireValue(
  condition: unknown,
  message = 'Invalid request',
): asserts condition {
  if (!condition) throw new Failure(400, message);
}
export const bytes = new TextEncoder();
export function base64(data: Uint8Array) {
  let raw = '';
  for (let i = 0; i < data.length; i += 8192)
    raw += String.fromCharCode(...data.subarray(i, i + 8192));
  return btoa(raw);
}
export function decode(data: string) {
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
}
const sha = /^[a-f0-9]{40}$/;
function path(value: string) {
  requireValue(
    typeof value === 'string' &&
      value.length <= 1000 &&
      !value.includes('\\') &&
      !Array.from(value).some((c) => c.charCodeAt(0) < 32),
  );
  const parts = value.split('/');
  requireValue(
    parts.every(
      (p) => p && p !== '.' && p !== '..' && p.toLowerCase() !== '.git',
    ),
  );
  return parts.map(encodeURIComponent).join('/');
}
export async function workspace(token: string, input: Record<string, string>) {
  async function call(
    route: string,
    body?: object,
    method = body ? 'POST' : 'GET',
  ) {
    const r = await fetch('https://api.github.com' + route, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
      headers: {
        Authorization: 'Bearer ' + token,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'TNC-workspace',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (!r.ok)
      throw new Failure(
        r.status,
        [409, 422].includes(r.status)
          ? 'GitHub rejected the change. Refresh and check branch or pull request status.'
          : r.status === 401
            ? 'Reconnect GitHub.'
            : 'Check GitHub permissions, installation and rate limits.',
      );
    return await r.json();
  }
  const { action, branch, head } = input;
  // A cursor is only a position. Re-fetch installation access and membership
  // for every action, including pages reached through an old or edited cursor.
  const cursor = input.cursor ?? '1:0:1';
  requireValue(/^[1-9]\d{0,5}:(?:0|[1-9]\d?):[1-9]\d{0,5}$/.test(cursor));
  const [page, offset, repoPage] = cursor.split(':').map(Number);
  const listing = await call('/user/installations?per_page=100&page=' + page);
  const installations = listing.installations as {
    id: number;
    suspended_at?: string | null;
  }[];
  const index = installations.findIndex(
    (i, n) => n >= offset && !i.suspended_at,
  );
  const hasMore =
    listing.total_count != null
      ? listing.total_count > 100 * page
      : installations.length === 100;
  let nextCursor = hasMore ? page + 1 + ':0:1' : '';
  const repos: {
    id: number;
    full_name: string;
    default_branch: string;
    private: boolean;
    cursor: string;
  }[] = [];
  if (index >= 0) {
    const response = await call(
      '/user/installations/' +
        installations[index].id +
        '/repositories?per_page=100&page=' +
        repoPage,
    );
    for (const r of response.repositories)
      repos.push({
        id: r.id,
        full_name: r.full_name,
        default_branch: r.default_branch,
        private: r.private,
        cursor: page + ':' + index + ':' + repoPage,
      });
    const next = installations.findIndex(
      (i, n) => n > index && !i.suspended_at,
    );
    if (next >= 0) nextCursor = page + ':' + next + ':1';
    if (
      response.total_count != null
        ? response.total_count > repoPage * 100
        : repos.length === 100
    )
      nextCursor = page + ':' + index + ':' + (repoPage + 1);
  }
  if (action === 'list') return { repos, nextCursor };
  const repo = repos.find((r) => r.id === Number(input.repo));
  if (!repo)
    throw new Failure(
      403,
      'Repository access unavailable. Refresh the repository list.',
    );
  if (action === 'access') return { verified: true };
  const root = '/repos/' + path(repo.full_name);
  const slice = input.page ?? '1';
  requireValue(/^[1-9]\d{0,5}$/.test(slice));
  if (action === 'branches') {
    const branches = await call(root + '/branches?per_page=100&page=' + slice);
    return {
      nextPage: branches.length === 100 ? String(Number(slice) + 1) : '',
      branches: branches.map(
        (b: { name: string; commit: { sha: string } }) => ({
          name: b.name,
          head: b.commit.sha,
        }),
      ),
    };
  }
  if (action === 'issues' || action === 'runs') {
    const issues = action === 'issues';
    const response = await call(
      root +
        (issues ? '/issues?state=open&' : '/actions/runs?') +
        'per_page=20&page=' +
        slice,
    );
    const rows = issues ? response : response.workflow_runs;
    const items = rows.map(
      (r: {
        id: number;
        number: number;
        title: string;
        name: string;
        display_title: string;
        status: string;
        conclusion: string;
        pull_request?: object;
      }) => {
        const id = issues ? r.number : r.id;
        requireValue(Number.isSafeInteger(id) && id > 0);
        const kind = issues
          ? r.pull_request
            ? 'pull'
            : 'issues'
          : 'actions/runs';
        return {
          id,
          title: issues ? r.title : r.display_title || r.name,
          status: issues
            ? r.pull_request
              ? 'Pull request'
              : 'Issue'
            : r.conclusion || r.status,
          url:
            'https://github.com/' +
            path(repo.full_name) +
            '/' +
            kind +
            '/' +
            id,
        };
      },
    );
    return {
      items,
      nextPage: items.length === 20 ? String(Number(slice) + 1) : '',
    };
  }
  const ref = path(branch);
  const current = await call(root + '/git/ref/heads/' + ref);
  if (
    current.ref !== 'refs/heads/' + branch ||
    current.object.sha !== head ||
    !sha.test(head)
  )
    throw new Failure(
      409,
      'Branch changed. Preserve your edits and refresh before continuing.',
    );
  if (action === 'branch') {
    requireValue(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(input.name));
    const name = 'tnc/' + input.name;
    await call(root + '/git/refs', { ref: 'refs/heads/' + name, sha: head });
    return { name };
  }
  if (action === 'tree') {
    const data = await call(root + '/git/trees/' + head + '?recursive=1');
    return {
      truncated: data.truncated,
      files: data.tree
        .filter(
          (f: { mode: string; size: number }) =>
            ['100644', '100755'].includes(f.mode) && f.size <= 256000,
        )
        .map((f: { path: string }) => f.path),
    };
  }
  if (action === 'pull') {
    requireValue(
      branch.startsWith('tnc/') &&
        branch !== repo.default_branch &&
        typeof input.title === 'string' &&
        input.title.trim() &&
        input.title.length <= 200,
    );
    const pr = await call(root + '/pulls', {
      head: branch,
      base: repo.default_branch,
      title: input.title,
    });
    return { url: pr.html_url };
  }
  const file = path(input.path);
  const data = await call(root + '/contents/' + file + '?ref=' + head);
  requireValue(
    data.type === 'file' &&
      data.encoding === 'base64' &&
      !data.target &&
      data.size <= 256000,
    'Only small text files are supported.',
  );
  const original = decode(data.content);
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      original,
    );
  } catch {
    throw new Failure(400, 'Unsupported encoding.');
  }
  requireValue(!text.includes('\0'), 'Binary files are unsupported.');
  if (action === 'read') return { text };
  requireValue(
    action === 'commit' &&
      branch.startsWith('tnc/') &&
      branch !== repo.default_branch &&
      !file.toLowerCase().startsWith('.github/workflows/'),
  );
  requireValue(
    typeof input.message === 'string' &&
      input.message.trim() &&
      input.message.length <= 250,
  );
  requireValue(
    typeof input.text === 'string' &&
      !input.text.includes('\0') &&
      bytes.encode(input.text).length <= 256000 &&
      text !== input.text,
  );
  const parent = await call(root + '/git/commits/' + head);
  const entry = await call(root + '/git/trees/' + head + '?recursive=1');
  const mode = entry.tree.find(
    (f: { path: string }) => f.path === input.path,
  )?.mode;
  requireValue(['100644', '100755'].includes(mode));
  const tree = await call(root + '/git/trees', {
    base_tree: parent.tree.sha,
    tree: [{ path: input.path, type: 'blob', mode, content: input.text }],
  });
  const commit = await call(root + '/git/commits', {
    tree: tree.sha,
    parents: [head],
    message: input.message,
  });
  await call(
    root + '/git/refs/heads/' + ref,
    { sha: commit.sha, force: false },
    'PATCH',
  );
  return { head: commit.sha };
}
