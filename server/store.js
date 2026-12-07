import crypto from "crypto";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, "..", ".data");
const usersPath = path.join(dataDir, "users.json");
const sessionsPath = path.join(dataDir, "sessions.json");
const secretPath = path.join(dataDir, "session.secret");

const CONFIG_DEFAULTS = {
  bananaBaseUrl: "https://api.147ai.cn",
  bananaApiKey: "",
  jimengAccessKey: "",
  jimengSecretKey: "",
  chatModel: "gpt-4o-mini",
  imageModel: "gemini-2.5-flash-image-preview",
  videoModel: "Seedance-2.0-fast-480p",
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

export function createUser({ email, passwordHash, salt, name }) {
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
    createdAt: new Date().toISOString(),
  };
  users.push(user);
  saveUsers(users);
  ensureDir(userDir(user.id));
  writeJson(path.join(userDir(user.id), "config.json"), { ...CONFIG_DEFAULTS });
  writeJson(path.join(userDir(user.id), "shots.json"), []);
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

export function getUserConfig(userId) {
  const file = path.join(userDir(userId), "config.json");
  return { ...CONFIG_DEFAULTS, ...readJson(file, {}) };
}

export function saveUserConfig(userId, partial = {}) {
  const current = getUserConfig(userId);
  const next = { ...current };
  for (const key of Object.keys(CONFIG_DEFAULTS)) {
    if (partial[key] === undefined || partial[key] === null) continue;
    const value = String(partial[key]).trim();
    if (
      (key === "bananaApiKey" || key === "jimengAccessKey" || key === "jimengSecretKey") &&
      (value === "" || value.includes("•") || value.includes("*"))
    ) {
      continue;
    }
    next[key] = value;
  }
  writeJson(path.join(userDir(userId), "config.json"), next);
  return next;
}

export function getUserShots(userId) {
  return readJson(path.join(userDir(userId), "shots.json"), []);
}

export function saveUserShots(userId, shots) {
  writeJson(path.join(userDir(userId), "shots.json"), Array.isArray(shots) ? shots : []);
  return getUserShots(userId);
}

export function hasBananaKey(config) {
  return Boolean(config?.bananaApiKey && config.bananaApiKey.startsWith("sk-"));
}

export function hasJimengKeys(config) {
  return Boolean(config?.jimengAccessKey && config?.jimengSecretKey);
}

export function capabilityStatus(config) {
  const banana = hasBananaKey(config);
  const jimeng = hasJimengKeys(config);
  return {
    chat: banana,
    image: banana,
    video: banana || jimeng,
    bananaReady: banana,
    jimengReady: jimeng,
  };
}

export function maskSecret(value = "") {
  if (!value) return "";
  if (value.length <= 8) return "••••••••";
  return `${value.slice(0, 4)}${"•".repeat(Math.min(value.length - 8, 16))}${value.slice(-4)}`;
}

export { CONFIG_DEFAULTS };
