import { useEffect, useRef, useState } from 'react';
import { useEditGuard } from '@/hooks/useEditGuard';
import { DiffEditor } from '@monaco-editor/react';
import Editor from '@/lib/localEditor';
import { supabase } from '@/integrations/supabase/client';
import Navigation from '@/components/Navigation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Repo = {
  id: number;
  full_name: string;
  default_branch: string;
  private: boolean;
};
type Branch = { name: string; head: string };
type Payload = {
  repos: Repo[];
  branches: Branch[];
  files: string[];
  truncated: boolean;
  url: string;
  text: string;
  head: string;
  name: string;
};
async function request(
  action: string,
  params: Record<string, string> = {},
): Promise<Payload> {
  const { data, error } = await supabase.functions.invoke('github-workspace', {
    body: { action, ...params },
  });
  if (error) {
    const reason = await error.context?.json?.().catch(() => null);
    throw new Error(
      reason?.error ||
        'GitHub is unavailable. Check the result before retrying.',
    );
  }
  return data;
}
export default function GitHub() {
  const [repos, setRepos] = useState<Repo[] | null>(null);
  const [repo, setRepo] = useState<Repo>();
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branch, setBranch] = useState<Branch>();
  const [files, setFiles] = useState<string[]>([]);
  const [path, setPath] = useState('');
  const [text, setText] = useState('');
  const [base, setBase] = useState('');
  const [diff, setDiff] = useState(false);
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const [title, setTitle] = useState('');
  const [pull, setPull] = useState('');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const started = useRef(false);
  const dirty = text !== base;
  useEditGuard(dirty);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  async function run(task: () => Promise<void>, discard = false) {
    if (
      busy ||
      (discard && dirty && !window.confirm('Discard unsaved changes?'))
    )
      return;
    setBusy(true);
    setStatus('');
    try {
      await task();
    } catch (e) {
      setStatus(
        e instanceof Error ? e.message : 'Unable to complete operation.',
      );
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(location.search);
    const code = params.get('code'),
      state = params.get('state');
    if (params.size) history.replaceState(history.state, '', location.pathname);
    void run(async () => {
      if (code && state) await request('exchange', { code, state });
      setRepos((await request('list')).repos);
    });
  });
  function clearFile() {
    setText('');
    setBase('');
    setPath('');
    setDiff(false);
    setMessage('');
  }
  function reset() {
    clearFile();
    setBranch(undefined);
    setBranches([]);
    setRepo(undefined);
    setFiles([]);
    setTitle('');
    setPull('');
    setName('');
    setQuery('');
  }
  const target = {
    repo: String(repo?.id),
    branch: branch?.name ?? '',
    head: branch?.head ?? '',
  };
  async function load(r: Repo, b: Branch, options: Branch[]) {
    const tree = await request('tree', {
      repo: String(r.id),
      branch: b.name,
      head: b.head,
    });
    reset();
    setRepo(r);
    setBranch(b);
    setBranches(options);
    setFiles(tree.files);
    if (tree.truncated) setStatus('GitHub returned a partial tree.');
  }
  async function selectRepo(r: Repo) {
    const { branches: options } = await request('branches', {
      repo: String(r.id),
    });
    const b =
      options.find((item) => item.name === r.default_branch) ?? options[0];
    if (!b) throw new Error('Initialize this repository in GitHub first.');
    await load(r, b, options);
  }
  const writable =
    branch?.name.startsWith('tnc/') && branch.name !== repo?.default_branch;
  const editable =
    writable && !path.toLowerCase().startsWith('.github/workflows/');
  const selectStyle =
    'border bg-background rounded-md px-2 py-2 text-sm max-w-full';
  return (
    <>
      <Navigation />
      <main className="club-main">
        <div className="club-hero">
          <div>
            <span className="club-label">Private workspace</span>
            <h1>GitHub</h1>
          </div>
          <Button
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(async () => {
                if (repos) {
                  await request('disconnect');
                  reset();
                  setRepos(null);
                  setStatus('GitHub disconnected.');
                } else location.assign((await request('start')).url);
              }, true)
            }
          >
            {repos ? 'Disconnect' : 'Connect GitHub'}
          </Button>
        </div>
        <p role="status" className="text-sm mb-4">
          {busy ? 'Contacting GitHub…' : status}
        </p>
        {!repos ? (
          <p>
            Connect your GitHub App account to work on selected repositories.
          </p>
        ) : (
          <>
            <p className="text-sm text-muted-foreground mb-4">
              Only installed repositories are available. Create a tnc/ branch to
              edit. Each reviewed file is committed separately.
            </p>
            <fieldset
              disabled={busy}
              className="flex flex-wrap items-center gap-2 mb-4"
            >
              <select
                className={selectStyle}
                value={repo?.id ?? ''}
                aria-label="Repository"
                onChange={(e) => {
                  const r = repos.find(
                    (item) => item.id === Number(e.target.value),
                  );
                  if (r) void run(() => selectRepo(r), true);
                }}
              >
                <option disabled value="">
                  Select repository
                </option>
                {repos.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.full_name}
                    {r.private ? ' · private' : ''}
                  </option>
                ))}
              </select>
              {repo && branch && (
                <>
                  <select
                    className={selectStyle}
                    value={branch.name}
                    aria-label="Branch"
                    onChange={(e) => {
                      const b = branches.find(
                        (item) => item.name === e.target.value,
                      );
                      if (b) void run(() => load(repo, b, branches), true);
                    }}
                  >
                    {branches.map((b) => (
                      <option key={b.name}>{b.name}</option>
                    ))}
                  </select>
                  <Button
                    variant="outline"
                    onClick={() => run(() => selectRepo(repo), true)}
                  >
                    Refresh repository
                  </Button>
                  <Input
                    className="w-44"
                    placeholder="New branch name"
                    aria-label="New branch name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                  <Button
                    disabled={!/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/.test(name)}
                    onClick={() =>
                      run(async () => {
                        const result = await request('branch', {
                          ...target,
                          name,
                        });
                        const next = { name: result.name, head: branch.head };
                        setBranches([...branches, next]);
                        setBranch(next);
                        setName('');
                        setPull('');
                      })
                    }
                  >
                    Create branch
                  </Button>
                </>
              )}
            </fieldset>
            {!repos.length && (
              <p>
                Install the GitHub App on your selected repositories, then
                reload this page.
              </p>
            )}
            {repo && branch && (
              <div className="grid md:grid-cols-[15rem_minmax(0,1fr)] gap-3">
                <aside>
                  <Input
                    placeholder="Filter paths"
                    aria-label="Filter paths"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  <p className="my-2 text-xs text-muted-foreground">
                    Regular files up to 250 KiB
                  </p>
                  <div className="max-h-60 md:max-h-[65vh] overflow-auto">
                    {files
                      .filter((f) =>
                        f.toLowerCase().includes(query.toLowerCase()),
                      )
                      .map((f) => (
                        <button
                          key={f}
                          disabled={busy}
                          aria-pressed={path === f}
                          className="text-left block w-full p-2 text-xs hover:bg-muted aria-pressed:bg-muted font-mono break-all"
                          onClick={() =>
                            run(async () => {
                              const data = await request('read', {
                                ...target,
                                path: f,
                              });
                              clearFile();
                              setPath(f);
                              setBase(data.text);
                              setText(data.text);
                            }, true)
                          }
                        >
                          {f}
                        </button>
                      ))}
                  </div>
                </aside>
                <section className="min-w-0 space-y-3">
                  {path ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <span>
                          {path} {dirty ? '· Unsaved' : ''}
                        </span>
                        <Button
                          disabled={busy}
                          variant="outline"
                          onClick={() => setDiff(!diff)}
                        >
                          {diff ? 'Edit' : 'Review diff'}
                        </Button>
                      </div>
                      {diff ? (
                        <DiffEditor
                          keepCurrentOriginalModel
                          keepCurrentModifiedModel
                          onMount={(editor) => {
                            const model = editor.getModel();
                            editor.onDidDispose(() =>
                              queueMicrotask(() => {
                                model?.original.dispose();
                                model?.modified.dispose();
                              }),
                            );
                          }}
                          height="55vh"
                          theme="vs-dark"
                          original={base}
                          modified={text}
                          options={{ readOnly: true, automaticLayout: true }}
                        />
                      ) : (
                        <Editor
                          key={path}
                          height="55vh"
                          theme="vs-dark"
                          path={path}
                          value={text}
                          onChange={(v) => setText(v ?? '')}
                          options={{
                            readOnly: busy || !editable,
                            automaticLayout: true,
                            minimap: { enabled: false },
                          }}
                        />
                      )}
                      {dirty && editable && diff && (
                        <div className="flex gap-2">
                          <Input
                            aria-label="Commit message"
                            placeholder="Commit message"
                            maxLength={250}
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                          />
                          <Button
                            disabled={busy || !message.trim()}
                            onClick={() =>
                              run(async () => {
                                const data = await request('commit', {
                                  ...target,
                                  path,
                                  text,
                                  message,
                                });
                                const next = { ...branch, head: data.head };
                                setBranch(next);
                                setBranches(
                                  branches.map((b) =>
                                    b.name === next.name ? next : b,
                                  ),
                                );
                                setBase(text);
                                setDiff(false);
                                setMessage('');
                                setStatus('Pushed ' + data.head.slice(0, 8));
                              })
                            }
                          >
                            Commit and push
                          </Button>
                        </div>
                      )}
                    </>
                  ) : (
                    <p>Choose a file to open it.</p>
                  )}
                  {writable && !pull && (
                    <div className="flex gap-2">
                      <Input
                        aria-label="Pull request title"
                        placeholder={'Pull request to ' + repo.default_branch}
                        value={title}
                        maxLength={200}
                        onChange={(e) => setTitle(e.target.value)}
                      />
                      <Button
                        disabled={busy || dirty || !title.trim()}
                        onClick={() =>
                          run(async () => {
                            setPull(
                              (await request('pull', { ...target, title })).url,
                            );
                          })
                        }
                      >
                        Open pull request
                      </Button>
                    </div>
                  )}
                  {pull && (
                    <a
                      className="underline"
                      href={pull}
                      target="_blank"
                      rel="noreferrer"
                    >
                      View pull request
                    </a>
                  )}
                </section>
              </div>
            )}
          </>
        )}
      </main>
    </>
  );
}
