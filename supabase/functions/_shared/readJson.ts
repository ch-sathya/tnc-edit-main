// Cap decoded HTTP body bytes even when the request has no Content-Length.
export async function readJson(req: Request, limit: number) {
  const type = req.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json') return { status: 415, error: 'JSON required' } as const;
  const reader = req.body?.getReader();
  if (!reader) return { status: 400, error: 'Missing request' } as const;
  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let bytes = 0;
    let raw = '';
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        return { status: 413, error: 'Request too large' } as const;
      }
      raw += decoder.decode(chunk.value, { stream: true });
    }
    return { status: 200, value: JSON.parse(raw + decoder.decode()) as unknown } as const;
  } catch {
    return { status: 400, error: 'Invalid JSON' } as const;
  } finally {
    reader.releaseLock();
  }
}
