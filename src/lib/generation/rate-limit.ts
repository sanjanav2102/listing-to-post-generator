const WINDOW_MS = 60_000;
const MAX_REQUESTS = 8;
const MAX_ACTIVE_GENERATIONS = 2;
const requests = new Map<string, { startedAt: number; count: number }>();
let activeGenerations = 0;

export function takeGenerationRequest(ip: string): boolean {
  const now = Date.now();
  const current = requests.get(ip);
  if (!current || now - current.startedAt >= WINDOW_MS) {
    requests.set(ip, { startedAt: now, count: 1 });
    pruneExpired(now);
    return true;
  }
  if (current.count >= MAX_REQUESTS) return false;
  current.count += 1;
  return true;
}

export function acquireGenerationSlot(): (() => void) | null {
  if (activeGenerations >= MAX_ACTIVE_GENERATIONS) return null;
  activeGenerations += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    activeGenerations = Math.max(0, activeGenerations - 1);
  };
}

function pruneExpired(now: number): void {
  if (requests.size < 500) return;
  for (const [ip, entry] of requests) {
    if (now - entry.startedAt >= WINDOW_MS) requests.delete(ip);
  }
}
