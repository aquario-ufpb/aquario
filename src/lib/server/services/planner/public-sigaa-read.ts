import "server-only";

const ORIGIN = "https://sigaa.ufpb.br";
let activeReads = 0;

/** Per-process sharing: callers may join a running job even when network capacity is full. */
export function createSingleflight<T>() {
  const pending = new Map<string, Promise<T>>();
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const existing = pending.get(key);
    if (existing) {
      return existing;
    }
    const request = Promise.resolve()
      .then(load)
      .finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

export async function readPublicSigaaHtml(path: string, timeout = 15000): Promise<string> {
  if (activeReads >= 4) {
    throw new Error("SIGAA_CURRICULUM_BUSY");
  }
  activeReads++;
  try {
    const response = await fetch(`${ORIGIN}${path}`, {
      redirect: "error",
      signal: AbortSignal.timeout(timeout),
      cache: "no-store",
    });
    if (!response.ok || Number(response.headers.get("content-length")) > 5000000) {
      throw new Error("SIGAA_CURRICULUM_UNAVAILABLE");
    }
    const html = await response.text();
    if (html.length > 5000000) {
      throw new Error("SIGAA_CURRICULUM_TOO_LARGE");
    }
    return html;
  } finally {
    activeReads--;
  }
}
