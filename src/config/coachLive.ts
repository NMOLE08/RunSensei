export function resolveCoachLiveUrl(raw: string | undefined, allowLoopback: boolean): string | null {
  const value = raw?.trim() || (allowLoopback ? 'ws://127.0.0.1:4798/live' : '');
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hash || url.pathname !== '/live') return null;
    if (url.protocol === 'wss:') return url.href;
    return allowLoopback && url.protocol === 'ws:' && ['localhost', '127.0.0.1'].includes(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}
