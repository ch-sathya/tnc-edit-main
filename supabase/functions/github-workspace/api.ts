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
  const { installations } = await call('/user/installations?per_page=100');
  const repos: {
    id: number;
    full_name: string;
    default_branch: string;
    private: boolean;
  }[] = [];
  for (const installation of installations.slice(0, 20)) {
    if (installation.suspended_at) continue;
    const { repositories } = await call(
      '/user/installations/' + installation.id + '/repositories?per_page=100',
    );
    for (const r of repositories)
      repos.push({
        id: r.id,
        full_name: r.full_name,
        default_branch: r.default_branch,
        private: r.private,
      });
  }
  if (action === 'list') return { repos };
  const repo = repos.find((r) => r.id === Number(input.repo));
  if (!repo) throw new Failure(403, 'Repository access unavailable.');
  const root = '/repos/' + path(repo.full_name);
  if (action === 'branches') {
    const branches = await call(root + '/branches?per_page=100');
    return {
      branches: branches.map(
        (b: { name: string; commit: { sha: string } }) => ({
          name: b.name,
          head: b.commit.sha,
        }),
      ),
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
