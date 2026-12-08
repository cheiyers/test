import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function canWriteDir(dir) {
  try {
    ensureDir(dir);
    const probe = path.join(dir, ".write-probe");
    fs.writeFileSync(probe, "ok", "utf8");
    fs.unlinkSync(probe);
    return true;
  } catch {
    return false;
  }
}

function resolveDataDir() {
  if (process.env.DATA_DIR) return path.resolve(process.env.DATA_DIR);
  const tmpDir = path.join("/tmp", "marketeam-studio-data");
  // Published hosts often cannot write under the app package root.
  if (process.env.CURSOR_APP_ID || process.env.NODE_ENV === "production") {
    return tmpDir;
  }
  const localDir = path.resolve(__dirname, "..", ".data");
  return canWriteDir(localDir) ? localDir : tmpDir;
}

const dataDir = resolveDataDir();
const usersPath = path.join(dataDir, "users.json");
const sessionsPath = path.join(dataDir, "sessions.json");
const secretPath = path.join(dataDir, "session.secret");

if (!canWriteDir(dataDir)) {
  console.error(`[desk] data dir not writable: ${dataDir}`);
}

const PROVIDER_DEFAULTS = {
  banana: {
    baseUrl: "https://api.147ai.cn",
    apiKey: "",
    chatModel: "gpt-4o-mini",
    imageModel: "gemini-2.5-flash-image-preview",
    videoModel: "Seedance-2.0-fast-480p",
  },
  jimeng: {
    accessKey: "",
    secretKey: "",
  },
  custom: {
    baseUrl: "https://api.openai.com",
    apiKey: "",
    chatModel: "gpt-4o-mini",
    imageModel: "gpt-image-1",
    videoModel: "sora",
  },
  pollinations: {
    note: "免费无 Key，有频率限制",
  },
  local_motion: {
    note: "用 ASSETS 静帧本地合成短视频动效",
  },
};

const MODULE_BINDING_DEFAULTS = {
  analyze: { provider: "banana", model: "" },
  plan: { provider: "banana", model: "" },
  assets: { provider: "banana", model: "" },
  prompt: { provider: "banana", model: "" },
  generate: { provider: "banana", model: "" },
};

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function readJson(file, fallback) {
  ensureDir(dataDir);
  if (!fs.existsSync(file)) return fallback;
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, JSON.stringify(value, null, 2), "utf8");
}

export function getSessionSecret() {
  ensureDir(dataDir);
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (fs.existsSync(secretPath)) return fs.readFileSync(secretPath, "utf8").trim();
  const secret = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(secretPath, secret, "utf8");
  return secret;
}

function userDir(userId) {
  return path.join(dataDir, "users", userId);
}

export function listUsers() {
  return readJson(usersPath, []);
}

function saveUsers(users) {
  writeJson(usersPath, users);
}

export function findUserByEmail(email) {
  const normalized = String(email || "").trim().toLowerCase();
  return listUsers().find((u) => u.email === normalized) || null;
}

export function findUserById(id) {
  return listUsers().find((u) => u.id === id) || null;
}

function bootstrapUserFiles(userId) {
  ensureDir(userDir(userId));
  const configPath = path.join(userDir(userId), "config.json");
  const shotsPath = path.join(userDir(userId), "shots.json");
  if (!fs.existsSync(configPath)) writeJson(configPath, defaultConfig());
  if (!fs.existsSync(shotsPath)) writeJson(shotsPath, []);
}

export function createUser({ email, passwordHash, salt, name, cursorSub }) {
  const users = listUsers();
  const normalized = String(email).trim().toLowerCase();
  if (users.some((u) => u.email === normalized)) {
    throw new Error("该邮箱已注册");
  }
  const user = {
    id: crypto.randomUUID(),
    email: normalized,
    name: String(name || normalized.split("@")[0]).trim(),
    passwordHash,
    salt,
    cursorSub: cursorSub || "",
    guest: false,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);
  bootstrapUserFiles(user.id);
  return publicUser(user);
}

/**
 * Map a verified Cursor viewer onto a desk user.
 * Only match by cursorSub — never attach to an existing email account
 * (that blocked email registration and could hijack password accounts).
 */
export function findOrCreateCursorUser({ cursorSub, email, name }) {
  const sub = String(cursorSub || "").trim();
  if (!sub) throw new Error("缺少 Cursor 身份");

  const users = listUsers();
  const existing = users.find((u) => u.cursorSub === sub);
  if (existing) {
    bootstrapUserFiles(existing.id);
    return existing;
  }

  const digest = crypto.createHash("sha256").update(sub).digest("hex").slice(0, 12);
  // Never claim a real email for Cursor-only rows — keeps email registration free of takeover.
  const accountEmail = `cursor-${digest}@users.local`;

  const created = {
    id: crypto.randomUUID(),
    email: accountEmail,
    name: String(name || email || "Creator").trim() || "Creator",
    passwordHash: "",
    salt: "",
    cursorSub: sub,
    guest: false,
    createdAt: new Date().toISOString(),
  };
  users.push(created);
  saveUsers(users);
  bootstrapUserFiles(created.id);
  return created;
}

/** Anonymous desk visitor — no email/password. Used when login/register UI is disabled. */
export function createGuestUser() {
  const id = crypto.randomUUID();
  const short = id.replace(/-/g, "").slice(0, 8);
  const users = listUsers();
  const user = {
    id,
    email: `guest-${short}@local`,
    name: "访客",
    passwordHash: "",
    salt: "",
    cursorSub: "",
    guest: true,
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);
  bootstrapUserFiles(user.id);
  return publicUser(user);
}

export function publicUser(user) {
  if (!user) return null;
  return { id: user.id, email: user.email, name: user.name, createdAt: user.createdAt };
}

export function createSession(userId) {
  const sessions = readJson(sessionsPath, {});
  const token = crypto.randomBytes(24).toString("hex");
  sessions[token] = {
    userId,
    createdAt: Date.now(),
    expiresAt: Date.now() + 1000 * 60 * 60 * 24 * 30,
  };
  writeJson(sessionsPath, sessions);
  return token;
}

export function getSession(token) {
  if (!token) return null;
  const sessions = readJson(sessionsPath, {});
  const session = sessions[token];
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    delete sessions[token];
    writeJson(sessionsPath, sessions);
    return null;
  }
  return session;
}

export function destroySession(token) {
  if (!token) return;
  const sessions = readJson(sessionsPath, {});
  delete sessions[token];
  writeJson(sessionsPath, sessions);
}

function defaultConfig() {
  return {
    providers: {
      banana: { ...PROVIDER_DEFAULTS.banana },
      jimeng: { ...PROVIDER_DEFAULTS.jimeng },
      custom: { ...PROVIDER_DEFAULTS.custom },
      pollinations: { ...PROVIDER_DEFAULTS.pollinations },
      local_motion: { ...PROVIDER_DEFAULTS.local_motion },
    },
    moduleBindings: {
      analyze: { ...MODULE_BINDING_DEFAULTS.analyze },
      plan: { ...MODULE_BINDING_DEFAULTS.plan },
      assets: { ...MODULE_BINDING_DEFAULTS.assets },
      prompt: { ...MODULE_BINDING_DEFAULTS.prompt },
      generate: { ...MODULE_BINDING_DEFAULTS.generate },
    },
  };
}

function migrateLegacyConfig(raw) {
  const base = defaultConfig();
  if (!raw || typeof raw !== "object") return base;

  // New shape
  if (raw.providers || raw.moduleBindings) {
    return {
      providers: {
        banana: { ...PROVIDER_DEFAULTS.banana, ...(raw.providers?.banana || {}) },
        jimeng: { ...PROVIDER_DEFAULTS.jimeng, ...(raw.providers?.jimeng || {}) },
        custom: { ...PROVIDER_DEFAULTS.custom, ...(raw.providers?.custom || {}) },
        pollinations: { ...PROVIDER_DEFAULTS.pollinations, ...(raw.providers?.pollinations || {}) },
        local_motion: { ...PROVIDER_DEFAULTS.local_motion, ...(raw.providers?.local_motion || {}) },
      },
      moduleBindings: {
        analyze: { ...MODULE_BINDING_DEFAULTS.analyze, ...(raw.moduleBindings?.analyze || {}) },
        plan: { ...MODULE_BINDING_DEFAULTS.plan, ...(raw.moduleBindings?.plan || {}) },
        assets: { ...MODULE_BINDING_DEFAULTS.assets, ...(raw.moduleBindings?.assets || {}) },
        prompt: { ...MODULE_BINDING_DEFAULTS.prompt, ...(raw.moduleBindings?.prompt || {}) },
        generate: { ...MODULE_BINDING_DEFAULTS.generate, ...(raw.moduleBindings?.generate || {}) },
      },
    };
  }

  // Legacy flat shape
  return {
    providers: {
      banana: {
        ...PROVIDER_DEFAULTS.banana,
        baseUrl: raw.bananaBaseUrl || PROVIDER_DEFAULTS.banana.baseUrl,
        apiKey: raw.bananaApiKey || "",
        chatModel: raw.chatModel || PROVIDER_DEFAULTS.banana.chatModel,
        imageModel: raw.imageModel || PROVIDER_DEFAULTS.banana.imageModel,
        videoModel: raw.videoModel || PROVIDER_DEFAULTS.banana.videoModel,
      },
      jimeng: {
        accessKey: raw.jimengAccessKey || "",
        secretKey: raw.jimengSecretKey || "",
      },
      custom: { ...PROVIDER_DEFAULTS.custom },
    },
    moduleBindings: { ...MODULE_BINDING_DEFAULTS },
  };
}

export function getUserConfig(userId) {
  const file = path.join(userDir(userId), "config.json");
  return migrateLegacyConfig(readJson(file, {}));
}

function isMasked(value) {
  const v = String(value || "");
  return v === "" || v.includes("•") || v.includes("*");
}

export async function saveUserConfig(userId, partial = {}) {
  const { assertSafeProviderBaseUrl } = await import("./security.js");
  const current = getUserConfig(userId);
  const next = structuredClone(current);

  // Accept nested providers / moduleBindings
  if (partial.providers) {
    for (const name of ["banana", "jimeng", "custom", "pollinations", "local_motion"]) {
      const incoming = partial.providers[name];
      if (!incoming || typeof incoming !== "object") continue;
      if (!next.providers[name]) next.providers[name] = {};
      for (const [key, value] of Object.entries(incoming)) {
        if (value === undefined || value === null) continue;
        const str = String(value).trim();
        if ((key === "apiKey" || key === "accessKey" || key === "secretKey") && isMasked(str)) {
          continue;
        }
        if (key === "baseUrl" && (name === "banana" || name === "custom")) {
          next.providers[name][key] = await assertSafeProviderBaseUrl(str);
          continue;
        }
        next.providers[name][key] = str;
      }
    }
  }

  if (partial.moduleBindings) {
    for (const mod of Object.keys(MODULE_BINDING_DEFAULTS)) {
      const incoming = partial.moduleBindings[mod];
      if (!incoming || typeof incoming !== "object") continue;
      if (incoming.provider) next.moduleBindings[mod].provider = String(incoming.provider);
      if (incoming.model !== undefined) next.moduleBindings[mod].model = String(incoming.model || "");
    }
  }

  // Backward-compatible flat fields
  const flatMap = {
    bananaBaseUrl: ["banana", "baseUrl"],
    bananaApiKey: ["banana", "apiKey"],
    chatModel: ["banana", "chatModel"],
    imageModel: ["banana", "imageModel"],
    videoModel: ["banana", "videoModel"],
    jimengAccessKey: ["jimeng", "accessKey"],
    jimengSecretKey: ["jimeng", "secretKey"],
  };
  for (const [flat, [provider, key]] of Object.entries(flatMap)) {
    if (partial[flat] === undefined || partial[flat] === null) continue;
    const str = String(partial[flat]).trim();
    if ((key === "apiKey" || key === "accessKey" || key === "secretKey") && isMasked(str)) continue;
    if (key === "baseUrl") {
      next.providers[provider][key] = await assertSafeProviderBaseUrl(str);
      continue;
    }
    next.providers[provider][key] = str;
  }

  // Re-validate persisted bases so old configs cannot keep unsafe hosts
  if (next.providers.banana?.baseUrl) {
    next.providers.banana.baseUrl = await assertSafeProviderBaseUrl(next.providers.banana.baseUrl);
  }
  if (next.providers.custom?.baseUrl) {
    next.providers.custom.baseUrl = await assertSafeProviderBaseUrl(next.providers.custom.baseUrl);
  }

  writeJson(path.join(userDir(userId), "config.json"), next);
  return next;
}

export function getUserShots(userId) {
  return readJson(path.join(userDir(userId), "shots.json"), []);
}

export function saveUserShots(userId, shots) {
  const list = Array.isArray(shots) ? shots.slice(0, 20) : [];
  const payload = JSON.stringify(list);
  // Cap stored shot payload (~4MB) to limit disk/memory abuse
  if (Buffer.byteLength(payload, "utf8") > 4 * 1024 * 1024) {
    throw new Error("镜头数据过大，请删除部分上传素材后再保存");
  }
  writeJson(path.join(userDir(userId), "shots.json"), list);
  return getUserShots(userId);
}

export function providerReady(name, providers) {
  if (name === "banana") {
    return Boolean(providers?.banana?.apiKey && String(providers.banana.apiKey).startsWith("sk-"));
  }
  if (name === "custom") {
    return Boolean(providers?.custom?.apiKey && providers?.custom?.baseUrl);
  }
  if (name === "jimeng") {
    return Boolean(providers?.jimeng?.accessKey && providers?.jimeng?.secretKey);
  }
  if (name === "pollinations" || name === "local_motion") {
    return true;
  }
  return false;
}

export function resolveModuleRuntime(config, moduleId) {
  const binding = config.moduleBindings?.[moduleId] || MODULE_BINDING_DEFAULTS[moduleId];
  const providerName = binding?.provider || "banana";
  const providers = config.providers || defaultConfig().providers;

  if (providerName === "jimeng") {
    return {
      moduleId,
      provider: "jimeng",
      ready: providerReady("jimeng", providers),
      jimengAccessKey: providers.jimeng.accessKey,
      jimengSecretKey: providers.jimeng.secretKey,
      model: binding.model || "",
    };
  }

  if (providerName === "pollinations") {
    return {
      moduleId,
      provider: "pollinations",
      ready: true,
      model: binding.model || "pollinations",
    };
  }

  if (providerName === "local_motion") {
    return {
      moduleId,
      provider: "local_motion",
      ready: true,
      model: binding.model || "ffmpeg-zoompan",
    };
  }

  const source = providerName === "custom" ? providers.custom : providers.banana;
  const kindDefault =
    moduleId === "assets"
      ? source.imageModel
      : moduleId === "generate"
        ? source.videoModel
        : source.chatModel;

  return {
    moduleId,
    provider: providerName === "custom" ? "custom" : "banana",
    ready: providerReady(providerName === "custom" ? "custom" : "banana", providers),
    bananaBaseUrl: source.baseUrl,
    bananaApiKey: source.apiKey,
    chatModel: binding.model || source.chatModel,
    imageModel: binding.model || source.imageModel,
    videoModel: binding.model || source.videoModel,
    model: binding.model || kindDefault,
  };
}

export function capabilityStatus(config) {
  const modules = {};
  for (const mod of Object.keys(MODULE_BINDING_DEFAULTS)) {
    const runtime = resolveModuleRuntime(config, mod);
    modules[mod] = {
      provider: runtime.provider,
      ready: runtime.ready,
      model: runtime.model || "",
    };
  }
  return {
    chat: modules.analyze.ready || modules.plan.ready || modules.prompt.ready,
    image: modules.assets.ready,
    video: modules.generate.ready,
    bananaReady: providerReady("banana", config.providers),
    jimengReady: providerReady("jimeng", config.providers),
    customReady: providerReady("custom", config.providers),
    pollinationsReady: true,
    localMotionReady: true,
    modules,
  };
}

export function maskSecret(value = "") {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}${"•".repeat(Math.min(value.length - 8, 16))}${value.slice(-4)}`;
}

export function publicConfig(config) {
  return {
    providers: {
      banana: {
        baseUrl: config.providers.banana.baseUrl,
        apiKey: maskSecret(config.providers.banana.apiKey),
        chatModel: config.providers.banana.chatModel,
        imageModel: config.providers.banana.imageModel,
        videoModel: config.providers.banana.videoModel,
      },
      jimeng: {
        accessKey: maskSecret(config.providers.jimeng.accessKey),
        secretKey: maskSecret(config.providers.jimeng.secretKey),
      },
      custom: {
        baseUrl: config.providers.custom.baseUrl,
        apiKey: maskSecret(config.providers.custom.apiKey),
        chatModel: config.providers.custom.chatModel,
        imageModel: config.providers.custom.imageModel,
        videoModel: config.providers.custom.videoModel,
      },
      pollinations: { ...(config.providers.pollinations || {}) },
      local_motion: { ...(config.providers.local_motion || {}) },
    },
    moduleBindings: config.moduleBindings,
  };
}

export { PROVIDER_DEFAULTS, MODULE_BINDING_DEFAULTS };
