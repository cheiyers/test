import dns from "dns/promises";
import net from "net";

const ALLOWED_PROVIDER_HOSTS = new Set([
  "api.147ai.cn",
  "api.openai.com",
  "api.openrouter.ai",
  "openrouter.ai",
  "api.deepseek.com",
  "api.groq.com",
  "generativelanguage.googleapis.com",
]);

const rateBuckets = new Map();
let ffmpegActive = 0;
const FFMPEG_MAX = 1;
const ffmpegWaiters = [];

function pruneBucket(key, now) {
  const bucket = rateBuckets.get(key);
  if (!bucket) return null;
  if (bucket.resetAt <= now) {
    rateBuckets.delete(key);
    return null;
  }
  return bucket;
}

/** Simple fixed-window rate limit. Returns null if allowed, or retry-after seconds. */
export function checkRateLimit(key, limit, windowMs) {
  const now = Date.now();
  let bucket = pruneBucket(key, now);
  if (!bucket) {
    bucket = { count: 0, resetAt: now + windowMs };
    rateBuckets.set(key, bucket);
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    return Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  }
  return null;
}

export function clientIp(req) {
  // Prefer Express' trusted proxy resolution (trust proxy) over raw client-supplied XFF.
  const expressIp = typeof req.ip === "string" ? req.ip.trim() : "";
  if (expressIp) return expressIp;
  return req.socket?.remoteAddress || "unknown";
}

export function rateLimitMiddleware({ name, limit, windowMs }) {
  return (req, res, next) => {
    const key = `${name}:${clientIp(req)}`;
    const retryAfter = checkRateLimit(key, limit, windowMs);
    if (retryAfter) {
      res.setHeader("Retry-After", String(retryAfter));
      return res.status(429).json({ error: "请求过于频繁，请稍后再试" });
    }
    next();
  };
}

function isPrivateIp(address) {
  const ip = String(address || "").replace(/^::ffff:/i, "");
  if (!net.isIP(ip)) return true;

  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
    if (a >= 224) return true; // multicast / reserved
    return false;
  }

  const normalized = ip.toLowerCase();
  if (normalized === "::1") return true;
  if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // ula
  if (normalized.startsWith("fe80")) return true; // link-local
  if (normalized.startsWith("ff")) return true; // multicast
  return false;
}

/**
 * Validate provider Base URL against SSRF:
 * https only, no credentials/ports, host allowlist, public DNS only.
 */
export async function assertSafeProviderBaseUrl(input) {
  const raw = String(input || "").trim();
  if (!raw) throw new Error("请填写 Base URL");

  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("Base URL 格式无效");
  }

  if (url.protocol !== "https:") {
    throw new Error("Base URL 仅支持 https");
  }
  if (url.username || url.password) {
    throw new Error("Base URL 不能包含用户名或密码");
  }
  if (url.port && url.port !== "443") {
    throw new Error("Base URL 仅允许默认 https 端口");
  }

  const host = url.hostname.toLowerCase();
  if (!host || net.isIP(host)) {
    throw new Error("Base URL 不能使用 IP 地址");
  }
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    host.endsWith(".lan") ||
    host.includes("metadata")
  ) {
    throw new Error("Base URL 主机名不被允许");
  }

  const allowed =
    ALLOWED_PROVIDER_HOSTS.has(host) ||
    [...ALLOWED_PROVIDER_HOSTS].some((allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`));
  if (!allowed) {
    throw new Error(
      "该 Base URL 主机未在允许列表中（支持 147AI / OpenAI / OpenRouter / DeepSeek / Groq 等）",
    );
  }

  let records;
  try {
    records = await dns.lookup(host, { all: true, verbatim: true });
  } catch {
    throw new Error("无法解析 Base URL 主机");
  }
  if (!records.length) throw new Error("无法解析 Base URL 主机");
  for (const record of records) {
    if (isPrivateIp(record.address)) {
      throw new Error("Base URL 不能指向内网或保留地址");
    }
  }

  // Normalize to origin (strip path/query) for stable provider bases
  return url.origin;
}

export function safeUpstreamError(status) {
  const code = Number(status) || 502;
  return `上游服务请求失败（${code}）`;
}

const FFMPEG_QUEUE_MAX = 3;
const FFMPEG_JOB_TIMEOUT_MS = 60_000;

/**
 * Run work under a single ffmpeg concurrency slot.
 * Rejects when the waiter queue is full; never waits unbounded.
 * Callers must enforce their own job timeout (e.g. kill ffmpeg).
 */
export async function withFfmpegSlot(fn) {
  if (ffmpegActive >= FFMPEG_MAX) {
    if (ffmpegWaiters.length >= FFMPEG_QUEUE_MAX) {
      throw new Error("本地动效队列已满，请稍后再试");
    }
    await new Promise((resolve) => {
      ffmpegWaiters.push({ resolve });
    });
  }
  ffmpegActive += 1;
  try {
    return await fn();
  } finally {
    ffmpegActive -= 1;
    const next = ffmpegWaiters.shift();
    if (next) next.resolve();
  }
}

export { ALLOWED_PROVIDER_HOSTS, FFMPEG_JOB_TIMEOUT_MS };
