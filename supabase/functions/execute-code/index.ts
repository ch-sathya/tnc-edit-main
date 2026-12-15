import { readJson } from '../_shared/readJson.ts';
import { createClient } from "npm:@supabase/supabase-js@2.120.0";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

interface ExecuteRequest {
  code: string;
  language: string;
  input?: string;
}

interface ExecuteResponse {
  success: boolean;
  output: string;
  error?: string;
  executionTime: number;
}

const JS_TIMEOUT_MS = 5000;

/**
 * Source executed inside an isolated Web Worker.
 *
 * The worker is created with `permissions: "none"`, so user code has no access
 * to the network, environment variables, or the file system, and it runs in a
 * separate isolate that we can hard-terminate on timeout.
 */
const WORKER_SOURCE = `
const outputs = [];
const format = (v) => {
  if (v === null) return 'null';
  if (v === undefined) return 'undefined';
  if (v instanceof Error) return v.name + ': ' + v.message;
  if (typeof v === 'object') { try { return JSON.stringify(v, null, 2); } catch { return String(v); } }
  return String(v);
};
const push = (prefix, args) => {
  if (outputs.length < 1000) outputs.push(prefix + args.map(format).join(' '));
};
const sandboxConsole = {
  log: (...a) => push('', a),
  error: (...a) => push('ERROR: ', a),
  warn: (...a) => push('WARN: ', a),
  info: (...a) => push('INFO: ', a),
  table: (d) => push('', [d]),
};

self.onmessage = (event) => {
  const { code, input } = event.data;
  try {
    const fn = new Function('console', 'input', '"use strict";' + code);
    const result = fn(sandboxConsole, input || '');
    Promise.resolve(result)
      .then(() => self.postMessage({ success: true, outputs }))
      .catch((err) => self.postMessage({ success: false, outputs, error: String(err && err.message || err) }));
  } catch (err) {
    self.postMessage({ success: false, outputs, error: String(err && err.message || err) });
  }
};
`;

// Sandboxed JavaScript execution (isolated worker, no permissions, hard timeout)
async function executeJavaScript(code: string, input?: string): Promise<ExecuteResponse> {
  const startTime = Date.now();
  let worker: Worker | undefined;
  let blobUrl: string | undefined;

  try {
    blobUrl = URL.createObjectURL(new Blob([WORKER_SOURCE], { type: 'application/javascript' }));
    worker = new Worker(blobUrl, {
      type: 'module',
      deno: { permissions: 'none' },
    });
  } catch (_err) {
    // Fail closed: never fall back to running untrusted code in this isolate.
    return {
      success: false,
      output: '',
      error: 'Sandboxed execution is unavailable on this runtime.',
      executionTime: Date.now() - startTime,
    };
  }

  const activeWorker = worker;

  try {
    const result = await new Promise<{ success: boolean; outputs: string[]; error?: string }>(
      (resolve, reject) => {
        const timer = setTimeout(
          () => reject(new Error(`Execution timeout (${JS_TIMEOUT_MS / 1000} seconds)`)),
          JS_TIMEOUT_MS,
        );
        activeWorker.onmessage = (event: MessageEvent) => {
          clearTimeout(timer);
          resolve(event.data);
        };
        activeWorker.onerror = (event: ErrorEvent) => {
          clearTimeout(timer);
          reject(new Error(event.message || 'Worker error'));
        };
        activeWorker.postMessage({ code, input: input || '' });
      },
    );

    const output = result.outputs.join('\n');
    return {
      success: result.success,
      output: result.success ? (output || '(No output)') : output,
      error: result.error,
      executionTime: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      output: '',
      error: error instanceof Error ? error.message : 'Unknown error',
      executionTime: Date.now() - startTime,
    };
  } finally {
    activeWorker.terminate();
    if (blobUrl) URL.revokeObjectURL(blobUrl);
  }
}

async function executeTypeScript(code: string, input?: string): Promise<ExecuteResponse> {
  const jsCode = code
    .replace(/:\s*\w+(\[\])?(\s*[=,){])/g, '$2')
    .replace(/interface\s+\w+\s*\{[^}]*\}/gs, '')
    .replace(/type\s+\w+\s*=\s*[^;]+;/g, '')
    .replace(/<\w+(\s*,\s*\w+)*>/g, '')
    .replace(/as\s+\w+/g, '')
    .replace(/:\s*(string|number|boolean|any|void|object|unknown|never)(\[\])?\s*([=,){;])/g, '$3');
  
  return executeJavaScript(jsCode, input);
}

// HTML rendering simulation
function executeHTML(code: string): ExecuteResponse {
  const startTime = Date.now();
  
  try {
    // Extract text content from HTML
    const textContent = code
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, '\n')
      .replace(/\n\s*\n/g, '\n')
      .trim();
    
    return {
      success: true,
      output: `HTML parsed successfully.\n\nText content:\n${textContent || '(No text content)'}`,
      executionTime: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      output: '',
      error: error instanceof Error ? error.message : 'HTML parsing error',
      executionTime: Date.now() - startTime,
    };
  }
}

// CSS validation simulation
function executeCSS(code: string): ExecuteResponse {
  const startTime = Date.now();
  
  try {
    const ruleCount = (code.match(/\{[^}]*\}/g) || []).length;
    const selectorCount = (code.match(/[^{]+\s*\{/g) || []).length;
    
    return {
      success: true,
      output: `CSS parsed successfully.\n\nSelectors: ${selectorCount}\nRules: ${ruleCount}`,
      executionTime: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      output: '',
      error: error instanceof Error ? error.message : 'CSS parsing error',
      executionTime: Date.now() - startTime,
    };
  }
}

// JSON validation
function executeJSON(code: string): ExecuteResponse {
  const startTime = Date.now();
  
  try {
    const parsed = JSON.parse(code);
    const formatted = JSON.stringify(parsed, null, 2);
    
    return {
      success: true,
      output: `JSON is valid!\n\nFormatted output:\n${formatted}`,
      executionTime: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      output: '',
      error: error instanceof Error ? error.message : 'Invalid JSON',
      executionTime: Date.now() - startTime,
    };
  }
}

function executeMarkdown(code: string): ExecuteResponse {
  const startTime = Date.now();
  
  try {
    const headings = (code.match(/^#+\s+.+$/gm) || []).length;
    const links = (code.match(/\[.+?\]\(.+?\)/g) || []).length;
    const codeBlocks = (code.match(/```[\s\S]*?```/g) || []).length;
    const lists = (code.match(/^[\s]*[-*+]\s+.+$/gm) || []).length;
    
    // Simple text extraction
    const plainText = code
      .replace(/```[\s\S]*?```/g, '')
      .replace(/`[^`]+`/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/^#+\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/^[-*+]\s+/gm, '• ')
      .trim();
    
    return {
      success: true,
      output: `Markdown parsed successfully.\n\nStats:\n- Headings: ${headings}\n- Links: ${links}\n- Code blocks: ${codeBlocks}\n- List items: ${lists}\n\nPlain text preview:\n${plainText.slice(0, 500)}${plainText.length > 500 ? '...' : ''}`,
      executionTime: Date.now() - startTime,
    };
  } catch (error) {
    return {
      success: false,
      output: '',
      error: error instanceof Error ? error.message : 'Markdown parsing error',
      executionTime: Date.now() - startTime,
    };
  }
}

const MAX_CODE_LENGTH = 100_000;
const MAX_INPUT_LENGTH = 10_000;
const MAX_OUTPUT_LENGTH = 50_000;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return new Response(null, { status: 405, headers: { ...corsHeaders, Allow: 'POST, OPTIONS' } });
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  try {
    // Execution is an authenticated-only capability.
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return json({ success: false, error: 'Unauthorized', output: '', executionTime: 0 }, 401);
    }
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const { data: claimsData, error: claimsError } = await supabase.auth.getClaims(
      authHeader.replace('Bearer ', ''),
    );
    if (claimsError || !claimsData?.claims?.sub || claimsData.claims.role !== 'authenticated') {
      return json({ success: false, error: 'Unauthorized', output: '', executionTime: 0 }, 401);
    }

    const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.slice(7));
    if (authError || !user || user.id !== claimsData.claims.sub) {
      return json({ success:false, error:'Unauthorized', output:'', executionTime:0 },401);
    }
    if (user.factors?.some(f => f.status === 'verified') && claimsData.claims.aal !== 'aal2') {
      return json({ success:false, error:'Verification required', output:'', executionTime:0 },403);
    }
    const payload = await readJson(req, 680000);
    if (payload.status !== 200) {
      return json({ success: false, error: payload.error, output: '', executionTime: 0 }, payload.status);
    }
    const body = payload.value as ExecuteRequest | null;
    const code = typeof body?.code === 'string' ? body.code : '';
    const language = typeof body?.language === 'string' ? body.language : '';
    const input = typeof body?.input === 'string' ? body.input : undefined;

    if (!code.trim()) {
      return json({ success: false, error: 'No code provided', output: '', executionTime: 0 }, 400);
    }
    if (code.length > MAX_CODE_LENGTH) {
      return json({ success: false, error: 'Code exceeds 100,000 characters', output: '', executionTime: 0 }, 400);
    }
    if (!language.trim()) {
      return json({ success: false, error: 'No language provided', output: '', executionTime: 0 }, 400);
    }
    if (input && input.length > MAX_INPUT_LENGTH) {
      return json({ success: false, error: 'Input exceeds 10,000 characters', output: '', executionTime: 0 }, 400);
    }




    let result: ExecuteResponse;

    switch (language.toLowerCase()) {
      case 'javascript':
        result = await executeJavaScript(code, input);
        break;
      case 'typescript':
        result = await executeTypeScript(code, input);
        break;
      case 'html':
        result = executeHTML(code);
        break;
      case 'css':
      case 'scss':
        result = executeCSS(code);
        break;
      case 'json':
        result = executeJSON(code);
        break;
      case 'markdown':
        result = executeMarkdown(code);
        break;
      default:
        result = { success: false, output: '', error: 'No runtime available for this language.', executionTime: 0 };
    }

    console.log(`Execution completed: ${result.success ? 'success' : 'failed'} in ${result.executionTime}ms`);

    if (result.output.length > MAX_OUTPUT_LENGTH) {
      result.output = result.output.slice(0, MAX_OUTPUT_LENGTH) + '\n… output truncated';
    }

    return json(result);
  } catch {
    console.error('Execution request failed');
    return json(
      {
        success: false,
        output: '',
        error: 'Execution unavailable',
        executionTime: 0,
      },
      500,
    );
  }
});
