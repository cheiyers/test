import crypto from "crypto";
import {
  createSession,
  createUser,
  destroySession,
  findUserByEmail,
  findUserById,
  getSession,
  publicUser,
} from "./store.js";

const COOKIE = "desk_session";

function scryptHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, passwordHash: scryptHash(password, salt) };
}

export function verifyPassword(password, user) {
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

export function setSessionCookie(res, token) {
  const secure = process.env.NODE_ENV === "production";
  res.cookie(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    maxAge: 1000 * 60 * 60 * 24 * 30,
    path: "/",
  });
}

export function clearSessionCookie(res) {
  res.clearCookie(COOKIE, { path: "/" });
}

export function readSessionToken(req) {
  return req.cookies?.[COOKIE] || "";
}

export function requireAuth(req, res, next) {
  const token = readSessionToken(req);
  const session = getSession(token);
  if (!session) {
    return res.status(401).json({ error: "请先登录", code: "UNAUTHORIZED" });
  }
  const user = findUserById(session.userId);
  if (!user) {
    destroySession(token);
    clearSessionCookie(res);
    return res.status(401).json({ error: "登录已失效，请重新登录", code: "UNAUTHORIZED" });
  }
  req.user = publicUser(user);
  req.sessionToken = token;
  next();
}

export function registerUser({ email, password, name }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const cleanPassword = String(password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error("请输入有效邮箱");
  }
  if (cleanPassword.length < 10) {
    throw new Error("密码至少 10 位");
  }
  if (!/[A-Za-z]/.test(cleanPassword) || !/[0-9]/.test(cleanPassword)) {
    throw new Error("密码需同时包含字母和数字");
  }
  const { salt, passwordHash } = hashPassword(cleanPassword);
  const user = createUser({ email: cleanEmail, passwordHash, salt, name });
  const token = createSession(user.id);
  return { user, token };
}

export function loginUser({ email, password }) {
  const user = findUserByEmail(email);
  if (!user) throw new Error("邮箱或密码错误");
  if (!verifyPassword(String(password || ""), user)) {
    throw new Error("邮箱或密码错误");
  }
  const token = createSession(user.id);
  return { user: publicUser(user), token };
}

export function logoutUser(token, res) {
  destroySession(token);
  clearSessionCookie(res);
}
