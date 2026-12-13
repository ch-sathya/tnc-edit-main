import { expect, it, vi } from 'vitest';
import { executeCode } from '../codeExecution';
import { runInBrowserSandbox } from '../browserSandbox';

vi.mock('../browserSandbox', () => ({ runInBrowserSandbox: vi.fn() }));

it.each(['python','rust','go','java','cpp','c','shell','sql','unknown'])('never simulates a successful %s run', async language => {
  const result = await executeCode('example', language);
  expect(result.success).toBe(false);
  expect(result.error).toContain('Editing only');
});

it('transpiles TypeScript without stripping colon text inside strings', async () => {
  await executeCode('const s: string = "value: string;"; console.log(s)', 'typescript');
  expect(runInBrowserSandbox).toHaveBeenCalledWith('const s = "value: string;"; console.log(s)', undefined);
});
