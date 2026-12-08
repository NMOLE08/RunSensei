const TIMEOUT_MS = 250;
const TTL_SECONDS = 90;

const CAS_SCRIPT = `
local current = redis.call("GET", KEYS[1])
if not current then
  current = ""
end
if current == ARGV[1] then
  redis.call("SET", KEYS[1], ARGV[2], "EX", ${TTL_SECONDS})
  return 1
end
return 0
`;

let tombstoneCounter = 0;

function createTombstone(): string {
  tombstoneCounter += 1;
  return `__torto_chat_deleted__:${Date.now().toString(36)}:${tombstoneCounter.toString(36)}:${Math.random().toString(36).slice(2)}`;
}

export function createChatRedis(url: string | undefined, token: string | undefined) {
  if (!url || !token || !url.trim() || !token.trim()) {
    return null;
  }

  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" || !parsed.hostname) {
    return null;
  }

  const endpoint = url.trim();
  const bearer = token.trim();

  const run = async (command: Array<string | number>): Promise<unknown> => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${bearer}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(command),
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new Error(`Redis command failed with status ${response.status}`);
      }

      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error("Redis returned an invalid response");
      }

      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("Redis returned an invalid response");
      }

      const record = payload as { result?: unknown; error?: unknown };
      if (record.error !== undefined && record.error !== null && record.error !== "") {
        throw new Error(`Redis command failed: ${String(record.error)}`);
      }
      if (!("result" in record)) {
        throw new Error("Redis response did not include a result");
      }

      return record.result;
    } finally {
      clearTimeout(timer);
    }
  };

  return {
    async get(key: string): Promise<string | null> {
      const result = await run(["GET", key]);
      if (result === null || typeof result === "string") {
        return result;
      }
      throw new Error("Redis GET returned an unexpected result");
    },

    async cas(key: string, expected: string | null, json: string): Promise<boolean> {
      const result = await run([
        "EVAL",
        CAS_SCRIPT,
        "1",
        key,
        expected === null ? "" : expected,
        json,
      ]);

      if (result === 1) {
        return true;
      }
      if (result === 0) {
        return false;
      }
      throw new Error("Redis CAS returned an unexpected result");
    },

    async clear(key: string): Promise<void> {
      const result = await run([
        "SET",
        key,
        createTombstone(),
        "EX",
        TTL_SECONDS,
      ]);

      if (result !== "OK") {
        throw new Error("Redis SET returned an unexpected result");
      }
    },
  };
}
