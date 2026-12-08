import crypto from "crypto";
import {
  createGuestUser,
  createSession,
  createUser,
  destroySession,
  findOrCreateCursorUser,
  findUserByEmail,
  findUserById,
  getSession,
  publicUser,
} from "./store.js";

async function getIdentity(req) {
  try {
    const mod = await import("../cursor/identity.ts");
    return await mod.getIdentity(req);
  } catch (error) {
    console.warn("[desk] cursor identity unavailable:", error?.message || error);
    return { verified: false, reason: "unavailable" };
  }
}

const COOKIE = "desk_session";
const OPT_OUT = "desk_opt_out";
const HEADER = "x-desk-session";

function scryptHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, passwordHash: scryptHash(password, salt) };
}

export function verifyPassword(password, user) {
  if (!user?.passwordHash || !user?.salt) return false;
  const hashed = scryptHash(password, user.salt);
  try {
    const a = Buffer.from(hashed, "hex");
    const b = Buffer.from(user.passwordHash, "hex");
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

function cookieSecure() {
  return process.env.NODE_ENV === "production" || Boolean(process.env.CURSOR_APP_ID);
}

export function setSessionCookie(res, token) {
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    maxAge: 1000 * 60 * 60 * 24 * 30,
    path: "/",
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
  });
}

export function markLogoutOptOut(res) {
  res.cookie(OPT_OUT, "1", {
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
    maxAge: 1000 * 60 * 60 * 24,
    path: "/",
  });
}

export function clearLogoutOptOut(res) {
  res.clearCookie(OPT_OUT, {
    path: "/",
    httpOnly: true,
    sameSite: "lax",
    secure: cookieSecure(),
  });
}

export function readSessionToken(req) {
  const header = req.get?.(HEADER) || req.headers?.[HEADER] || "";
  if (header) return String(header).trim();
  return req.cookies?.[COOKIE] || "";
}

async function userFromCursorIdentity(req, res, { setCookie = true, ignoreOptOut = false } = {}) {
  if (!ignoreOptOut && req.cookies?.[OPT_OUT] === "1") return null;
  const identity = await getIdentity(req);
  if (!identity.verified || identity.kind !== "person") return null;
  const user = findOrCreateCursorUser({
    cursorSub: identity.sub,
    email: identity.email,
    name: identity.name,
  });
  if (setCookie) {
    const token = createSession(user.id);
    setSessionCookie(res, token);
    req.sessionToken = token;
  }
  return { user: publicUser(user), token: req.sessionToken || "" };
}

export async function loginWithCursorIdentity(req, res) {
  clearLogoutOptOut(res);
  const result = await userFromCursorIdentity(req, res, { setCookie: true, ignoreOptOut: true });
  if (!result) return null;
  return result;
}

/**
 * Resume an existing session or mint a guest.
 * Only call from the rate-limited /api/auth/guest (or cursor fallback) path —
 * never from requireAuth, which must not create accounts.
 */
export function ensureGuestSession(req, res) {
  clearLogoutOptOut(res);
  const token = readSessionToken(req);
  const session = getSession(token);
  if (session) {
    const user = findUserById(session.userId);
    if (user) {
      req.user = publicUser(user);
      req.sessionToken = token;
      return { user: publicUser(user), token };
    }
    destroySession(token);
    clearSessionCookie(res);
  }
  const user = createGuestUser();
  const newToken = createSession(user.id);
  setSessionCookie(res, newToken);
  req.user = user;
  req.sessionToken = newToken;
  return { user, token: newToken };
}

export async function requireAuth(req, res, next) {
  try {
    const token = readSessionToken(req);
    const session = getSession(token);
    if (session) {
      const user = findUserById(session.userId);
      if (user) {
        req.user = publicUser(user);
        req.sessionToken = token;
        return next();
      }
      destroySession(token);
      clearSessionCookie(res);
    }
    // Do not mint guests here — that caused unbounded account creation under scan traffic.
    return res.status(401).json({
      error: "请先进入工作台获取会话",
      code: "UNAUTHORIZED",
    });
  } catch (error) {
    return res.status(500).json({ error: error.message || "认证失败", code: "AUTH_ERROR" });
  }
}

function assertPasswordPolicy(password) {
  const cleanPassword = String(password || "");
  if (cleanPassword.length < 8) {
    throw new Error("密码至少 8 位");
  }
  if (!/[A-Za-z]/.test(cleanPassword) || !/[0-9]/.test(cleanPassword)) {
    throw new Error("密码需同时包含字母和数字（例如 Pass1234）");
  }
  return cleanPassword;
}

/** Register a new email account. Never overwrites an existing account's password. */
export async function registerUser(_req, { email, password, name }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("请输入有效邮箱");
  }
  const cleanPassword = assertPasswordPolicy(password);
  const { salt, passwordHash } = hashPassword(cleanPassword);

  if (findUserByEmail(cleanEmail)) {
    throw new Error("该邮箱已注册，请切换到「邮箱登录」");
  }

  const user = createUser({ email: cleanEmail, passwordHash, salt, name });
  const token = createSession(user.id);
  return { user, token, reclaimed: false };
}

export function loginUser({ email, password }) {
  const user = findUserByEmail(email);
  if (!user) throw new Error("邮箱或密码错误。若还没有账号请先注册");
  if (!user.passwordHash || !user.salt) {
    throw new Error("该邮箱尚未设置密码，请先注册");
  }
  if (!verifyPassword(String(password || ""), user)) {
    throw new Error("邮箱或密码错误");
  }
  const token = createSession(user.id);
  return { user: publicUser(user), token };
}

export function logoutUser(token, res) {
  destroySession(token);
  clearSessionCookie(res);
  markLogoutOptOut(res);
}
