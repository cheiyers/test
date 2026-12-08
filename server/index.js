import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  clearSessionCookie,
  ensureGuestSession,
  loginWithCursorIdentity,
  logoutUser,
  readSessionToken,
  requireAuth,
} from "./auth.js";
import {
  capabilityStatus,
  destroySession,
  findUserById,
  getSession,
  getUserConfig,
  getUserShots,
  publicConfig,
  publicUser,
  resolveModuleRuntime,
  saveUserConfig,
  saveUserShots,
} from "./store.js";
import {
  chatCompletion,
  createVideo,
  generateImage,
  getVideoStatus,
  resolveVideoUrl,
} from "./providers/banana.js";
import { createJimengTask, getJimengResult } from "./providers/jimeng.js";
import { pollinationsChat, pollinationsImage } from "./providers/pollinations.js";
import { createLocalMotionVideo } from "./providers/localMotion.js";
import { rateLimitMiddleware } from "./security.js";

async function runChat(runtime, payload) {
  if (runtime.provider === "pollinations") return pollinationsChat(payload);
  return chatCompletion(toBananaConfig(runtime), payload);
}

async function runImage(runtime, payload) {
  if (runtime.provider === "pollinations") {
    return pollinationsImage(payload);
  }
  return generateImage(toBananaConfig(runtime), {
    prompt: payload.prompt,
    aspectRatio: payload.aspectRatio,
    referenceImage: payload.referenceImage,
  });
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const isProd = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 8787);

const app = express();
app.set("trust proxy", 1);

function isAllowedCorsOrigin(origin) {
  // Same-origin browser calls send no Origin; reflect nothing extra in production.
  if (!origin) return true;
  if (!isProd) {
    try {
      const host = new URL(origin).hostname.toLowerCase();
      return host === "127.0.0.1" || host === "localhost";
    } catch {
      return false;
    }
  }
  try {
    const host = new URL(origin).hostname.toLowerCase();
    return host === "marketeam-studio.apps.grok.bot";
  } catch {
    return false;
  }
}

app.use(
  cors({
    origin(origin, callback) {
      callback(null, isAllowedCorsOrigin(origin));
    },
    credentials: true,
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: "8mb" }));

const authLimiter = rateLimitMiddleware({ name: "auth", limit: 60, windowMs: 15 * 60 * 1000 });
/** Light limit only — shared egress IPs must not lock every visitor out of the desk. */
const enterLimiter = rateLimitMiddleware({ name: "enter", limit: 120, windowMs: 15 * 60 * 1000 });
const moduleLimiter = rateLimitMiddleware({ name: "module", limit: 120, windowMs: 15 * 60 * 1000 });

function toBananaConfig(runtime) {
  return {
    bananaBaseUrl: runtime.bananaBaseUrl,
    bananaApiKey: runtime.bananaApiKey,
    chatModel: runtime.chatModel || runtime.model,
    imageModel: runtime.imageModel || runtime.model,
    videoModel: runtime.videoModel || runtime.model,
  };
}

function requireModule(req, res, moduleId) {
  const config = getUserConfig(req.user.id);
  const runtime = resolveModuleRuntime(config, moduleId);
  if (!runtime.ready) {
    res.status(400).json({
      error: `请先为 ${moduleId.toUpperCase()} 模块配置可用的网站 API`,
      code: "SETUP_REQUIRED",
      module: moduleId,
      provider: runtime.provider,
    });
    return null;
  }
  return { config, runtime };
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "production-desk", auth: true, perModuleApis: true });
});

app.get("/api/me", async (req, res) => {
  try {
    const token = readSessionToken(req);
    const session = getSession(token);
    if (session) {
      const user = findUserById(session.userId);
      if (user) return res.json({ user: publicUser(user) });
      destroySession(token);
      clearSessionCookie(res);
    }
    return res.json({ user: null });
  } catch (error) {
    return res.status(500).json({ error: error.message || "读取会话失败" });
  }
});

function sendEnterError(res, error, fallback) {
  const message = error?.message || fallback;
  const status = /名额已满|过于频繁/.test(message) ? 429 : 500;
  if (status === 429) res.setHeader("Retry-After", "60");
  res.status(status).json({
    error: message,
    code: status === 429 ? "ENTER_LIMIT" : "ENTER_ERROR",
  });
}

/** Unified desk enter: Cursor identity when present, otherwise guest. */
app.post("/api/auth/enter", enterLimiter, async (req, res) => {
  try {
    const cursor = await loginWithCursorIdentity(req, res);
    if (cursor?.user) {
      return res.json({ ok: true, user: cursor.user, token: cursor.token, via: "cursor" });
    }
    const guest = ensureGuestSession(req, res);
    return res.json({ ok: true, user: guest.user, token: guest.token, via: "guest", guest: true });
  } catch (error) {
    return sendEnterError(res, error, "进入工作台失败");
  }
});

/** Mint or resume an anonymous guest session (login/register UI removed). */
app.post("/api/auth/guest", enterLimiter, (req, res) => {
  try {
    const result = ensureGuestSession(req, res);
    res.json({ ok: true, user: result.user, token: result.token });
  } catch (error) {
    sendEnterError(res, error, "访客会话创建失败");
  }
});

app.post("/api/auth/cursor", enterLimiter, async (req, res) => {
  try {
    const result = await loginWithCursorIdentity(req, res);
    if (!result?.user) {
      const guest = ensureGuestSession(req, res);
      return res.json({ ok: true, user: guest.user, token: guest.token, guest: true, via: "guest" });
    }
    res.json({ ok: true, user: result.user, token: result.token, via: "cursor" });
  } catch (error) {
    sendEnterError(res, error, "Cursor 身份进入失败");
  }
});

app.post("/api/auth/register", (_req, res) => {
  res.status(410).json({ error: "注册已关闭，请直接进入工作台", code: "AUTH_DISABLED" });
});

app.post("/api/auth/login", (_req, res) => {
  res.status(410).json({ error: "登录已关闭，请直接进入工作台", code: "AUTH_DISABLED" });
});

app.post("/api/auth/logout", (req, res) => {
  logoutUser(readSessionToken(req), res);
  res.json({ ok: true });
});

app.get("/api/setup", requireAuth, (req, res) => {
  const config = getUserConfig(req.user.id);
  const caps = capabilityStatus(config);
  const pub = publicConfig(config);
  res.json({
    configured: caps.bananaReady || caps.customReady || caps.jimengReady,
    bananaReady: caps.bananaReady,
    jimengReady: caps.jimengReady,
    customReady: caps.customReady,
    capabilities: caps,
    providers: pub.providers,
    moduleBindings: pub.moduleBindings,
    // legacy mirrors for older UI bits
    bananaBaseUrl: pub.providers.banana.baseUrl,
    bananaApiKey: pub.providers.banana.apiKey,
    jimengAccessKey: pub.providers.jimeng.accessKey,
    jimengSecretKey: pub.providers.jimeng.secretKey,
    chatModel: pub.providers.banana.chatModel,
    imageModel: pub.providers.banana.imageModel,
    videoModel: pub.providers.banana.videoModel,
  });
});

app.post("/api/setup", requireAuth, async (req, res) => {
  try {
    const next = await saveUserConfig(req.user.id, req.body || {});
    const caps = capabilityStatus(next);
    res.json({
      ok: true,
      configured: caps.bananaReady || caps.customReady || caps.jimengReady,
      bananaReady: caps.bananaReady,
      jimengReady: caps.jimengReady,
      customReady: caps.customReady,
      capabilities: caps,
      moduleBindings: next.moduleBindings,
    });
  } catch (error) {
    res.status(400).json({ error: error.message || "保存配置失败" });
  }
});

app.get("/api/shots", requireAuth, (req, res) => {
  res.json({ shots: getUserShots(req.user.id) });
});

app.put("/api/shots", requireAuth, (req, res) => {
  try {
    const shots = saveUserShots(req.user.id, req.body?.shots || []);
    res.json({ shots });
  } catch (error) {
    res.status(400).json({ error: error.message || "保存镜头失败" });
  }
});

app.post("/api/module/analyze", requireAuth, moduleLimiter, async (req, res) => {
  try {
    const ctx = requireModule(req, res, "analyze");
    if (!ctx) return;
    const idea = String(req.body?.idea || "").trim();
    const referenceNote = String(req.body?.referenceNote || "").trim();
    if (!idea) return res.status(400).json({ error: "请输入要分析的素材/想法" });
    const { text } = await runChat(ctx.runtime, {
      system:
        "你是影视前期分析顾问。请用简洁中文输出：1) 画面可行性 2) 风险点 3) 建议镜头结构 4) 风格关键词。不要废话。",
      user: `请分析这个创作想法：\n${idea}${referenceNote ? `\n\n用户已上传参考素材说明：${referenceNote}` : ""}`,
    });
    res.json({ module: "analyze", provider: ctx.runtime.provider, output: text });
  } catch (error) {
    res.status(502).json({ error: error.message || "ANALYZE 失败" });
  }
});

app.post("/api/module/plan", requireAuth, moduleLimiter, async (req, res) => {
  try {
    const ctx = requireModule(req, res, "plan");
    if (!ctx) return;
    const idea = String(req.body?.idea || "").trim();
    const analysis = String(req.body?.analysis || "").trim();
    const referenceNote = String(req.body?.referenceNote || "").trim();
    if (!idea) return res.status(400).json({ error: "请输入需求" });
    const { text } = await runChat(ctx.runtime, {
      system:
        "你是制片沟通顾问。输出可执行方案：目标成片、镜头拆解、资产清单、生成顺序、备选方案。中文，条目清晰。",
      user: `创作想法：${idea}\n\n上游分析结果：\n${analysis || "（暂无）"}${referenceNote ? `\n\n参考素材：${referenceNote}` : ""}\n\n请给出沟通方案。`,
    });
    res.json({ module: "plan", provider: ctx.runtime.provider, output: text });
  } catch (error) {
    res.status(502).json({ error: error.message || "PLAN 失败" });
  }
});

app.post("/api/module/assets", requireAuth, moduleLimiter, async (req, res) => {
  try {
    const ctx = requireModule(req, res, "assets");
    if (!ctx) return;
    const prompt = String(req.body?.prompt || "").trim();
    const aspectRatio = req.body?.aspectRatio || "16:9";
    const referenceImage = req.body?.referenceImage;
    if (!prompt) return res.status(400).json({ error: "请输入资产/参考图提示词" });
    const result = await runImage(ctx.runtime, { prompt, aspectRatio, referenceImage });
    res.json({ module: "assets", provider: ctx.runtime.provider, ...result });
  } catch (error) {
    res.status(502).json({ error: error.message || "ASSETS 出图失败" });
  }
});

app.post("/api/module/prompt", requireAuth, moduleLimiter, async (req, res) => {
  try {
    const ctx = requireModule(req, res, "prompt");
    if (!ctx) return;
    const idea = String(req.body?.idea || "").trim();
    const plan = String(req.body?.plan || "").trim();
    const analysis = String(req.body?.analysis || "").trim();
    if (!idea) return res.status(400).json({ error: "请输入需求" });
    const { text } = await runChat(ctx.runtime, {
      system:
        "你是 AI 视频提示词工程师。输出两段：IMAGE_PROMPT 与 VIDEO_PROMPT。要求电影感、可直接用于生成，不要解释。",
      user: `想法：${idea}\n分析：${analysis || "无"}\n方案：${plan || "无"}\n请输出最终提示词。`,
    });
    res.json({ module: "prompt", provider: ctx.runtime.provider, output: text });
  } catch (error) {
    res.status(502).json({ error: error.message || "PROMPT 失败" });
  }
});

app.post("/api/module/generate", requireAuth, moduleLimiter, async (req, res) => {
  try {
    const ctx = requireModule(req, res, "generate");
    if (!ctx) return;
    const {
      prompt,
      aspectRatio = "16:9",
      duration = 5,
      referenceImage,
      referenceImageUrl,
    } = req.body || {};
    if (!prompt) return res.status(400).json({ error: "缺少视频提示词" });

    // Allow request override, else use module binding
    const provider = req.body?.provider || ctx.runtime.provider;

    if (provider === "local_motion") {
      const result = await createLocalMotionVideo({
        referenceImage: referenceImageUrl || referenceImage,
        duration,
        aspectRatio,
      });
      return res.json({ module: "generate", ...result });
    }

    if (provider === "jimeng") {
      const jimengRuntime = resolveModuleRuntime(
        {
          ...ctx.config,
          moduleBindings: {
            ...ctx.config.moduleBindings,
            generate: { provider: "jimeng", model: ctx.runtime.model },
          },
        },
        "generate",
      );
      if (!jimengRuntime.ready) {
        return res.status(400).json({
          error: "请先为 GENERATE 配置即梦 / 火山 AK/SK",
          code: "JIMENG_SETUP_REQUIRED",
        });
      }
      const jimengImage = [referenceImage, referenceImageUrl].find((v) =>
        String(v || "").startsWith("data:"),
      );
      const result = await createJimengTask(
        {
          jimengAccessKey: jimengRuntime.jimengAccessKey,
          jimengSecretKey: jimengRuntime.jimengSecretKey,
        },
        {
          prompt,
          aspectRatio,
          duration,
          imageUrl: jimengImage,
        },
      );
      return res.json({
        module: "generate",
        provider: "jimeng",
        taskId: result.taskId,
        status: result.status,
        progress: result.progress,
      });
    }

    const result = await createVideo(toBananaConfig(ctx.runtime), {
      prompt,
      aspectRatio,
      duration,
      referenceImage,
      referenceImageUrl,
    });
    res.json({
      module: "generate",
      provider: ctx.runtime.provider,
      taskId: result.taskId,
      status: result.status,
      progress: result.progress,
    });
  } catch (error) {
    res.status(502).json({ error: error.message || "GENERATE 失败" });
  }
});

app.get("/api/module/generate/:taskId", requireAuth, moduleLimiter, async (req, res) => {
  try {
    const config = getUserConfig(req.user.id);
    const provider = String(req.query.provider || "banana");
    if (provider === "jimeng") {
      const runtime = resolveModuleRuntime(
        {
          ...config,
          moduleBindings: { ...config.moduleBindings, generate: { provider: "jimeng", model: "" } },
        },
        "generate",
      );
      if (!runtime.ready) return res.status(400).json({ error: "即梦密钥未配置" });
      const result = await getJimengResult(
        {
          jimengAccessKey: runtime.jimengAccessKey,
          jimengSecretKey: runtime.jimengSecretKey,
        },
        req.params.taskId,
      );
      return res.json({
        provider: "jimeng",
        taskId: result.taskId,
        status: result.status,
        progress: result.progress,
        videoUrl: result.videoUrl || "",
      });
    }

    const runtime = resolveModuleRuntime(config, "generate");
    if (!runtime.ready && runtime.provider === "jimeng") {
      // fall back to banana credentials if generate bound elsewhere but query asks banana
    }
    const bananaRuntime =
      runtime.provider === "jimeng"
        ? resolveModuleRuntime(
            {
              ...config,
              moduleBindings: { ...config.moduleBindings, generate: { provider: "banana", model: "" } },
            },
            "generate",
          )
        : runtime;
    if (!bananaRuntime.ready) return res.status(400).json({ error: "视频 API 未配置" });
    const bananaConfig = toBananaConfig(bananaRuntime);
    const result = await getVideoStatus(bananaConfig, req.params.taskId);
    const videoUrl = await resolveVideoUrl(bananaConfig, result);
    res.json({
      provider: "banana",
      taskId: result.id,
      status: result.status,
      progress: result.progress,
      videoUrl,
    });
  } catch (error) {
    res.status(502).json({ error: error.message || "查询生成任务失败" });
  }
});

if (isProd) {
  const dist = path.join(root, "dist");
  if (!fs.existsSync(path.join(dist, "index.html"))) {
    console.warn("[desk] dist/ missing — run npm run build before start");
  }
  app.use(express.static(dist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(dist, "index.html"));
  });
}

// Always return JSON for unknown API routes (never HTML 404 pages).
app.use("/api", (req, res) => {
  res.status(404).json({ error: `接口不存在: ${req.method} ${req.path}`, code: "NOT_FOUND" });
});

const host = process.env.HOST || (isProd ? "0.0.0.0" : "127.0.0.1");
app.listen(port, host, () => {
  console.log(`[desk] API listening on http://${host}:${port}`);
  console.log(`[desk] auth routes: /api/auth/enter /api/auth/guest /api/auth/cursor`);
  if (!fs.existsSync(path.join(root, ".data"))) {
    fs.mkdirSync(path.join(root, ".data"), { recursive: true });
  }
});
