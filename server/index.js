import cors from "cors";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import {
  getConfig,
  hasBananaKey,
  hasJimengKeys,
  saveConfig,
  maskSecret,
  capabilityStatus,
} from "./config.js";
import {
  generateImage,
  createVideo,
  getVideoStatus,
  resolveVideoUrl,
  chatCompletion,
} from "./providers/banana.js";
import { createJimengTask, getJimengResult } from "./providers/jimeng.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const isProd = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 8787);

const app = express();
app.use(cors());
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "production-desk" });
});

app.get("/api/setup", (_req, res) => {
  const config = getConfig();
  const caps = capabilityStatus(config);
  res.json({
    configured: caps.bananaReady,
    bananaReady: caps.bananaReady,
    jimengReady: caps.jimengReady,
    capabilities: caps,
    bananaBaseUrl: config.bananaBaseUrl,
    bananaApiKey: maskSecret(config.bananaApiKey),
    jimengAccessKey: maskSecret(config.jimengAccessKey),
    jimengSecretKey: maskSecret(config.jimengSecretKey),
    chatModel: config.chatModel,
    imageModel: config.imageModel,
    videoModel: config.videoModel,
  });
});

app.post("/api/setup", (req, res) => {
  try {
    const body = req.body || {};
    const next = saveConfig({
      bananaBaseUrl: body.bananaBaseUrl,
      bananaApiKey: body.bananaApiKey,
      jimengAccessKey: body.jimengAccessKey,
      jimengSecretKey: body.jimengSecretKey,
      chatModel: body.chatModel,
      imageModel: body.imageModel,
      videoModel: body.videoModel,
    });
    const caps = capabilityStatus(next);
    res.json({
      ok: true,
      configured: caps.bananaReady,
      bananaReady: caps.bananaReady,
      jimengReady: caps.jimengReady,
      capabilities: caps,
    });
  } catch (error) {
    res.status(400).json({ error: error.message || "保存配置失败" });
  }
});

function requireBanana(res) {
  const config = getConfig();
  if (!hasBananaKey(config)) {
    res.status(400).json({
      error: "请先连接 147AI API 令牌",
      code: "SETUP_REQUIRED",
    });
    return null;
  }
  return config;
}

app.post("/api/module/analyze", async (req, res) => {
  try {
    const config = requireBanana(res);
    if (!config) return;
    const idea = String(req.body?.idea || "").trim();
    if (!idea) return res.status(400).json({ error: "请输入要分析的素材/想法" });

    const { text } = await chatCompletion(config, {
      system:
        "你是影视前期分析顾问。请用简洁中文输出：1) 画面可行性 2) 风险点 3) 建议镜头结构 4) 风格关键词。不要废话。",
      user: `请分析这个创作想法：\n${idea}`,
    });
    res.json({ module: "analyze", output: text });
  } catch (error) {
    res.status(502).json({ error: error.message || "ANALYZE 失败" });
  }
});

app.post("/api/module/plan", async (req, res) => {
  try {
    const config = requireBanana(res);
    if (!config) return;
    const idea = String(req.body?.idea || "").trim();
    const analysis = String(req.body?.analysis || "").trim();
    if (!idea) return res.status(400).json({ error: "请输入需求" });

    const { text } = await chatCompletion(config, {
      system:
        "你是制片沟通顾问。输出可执行方案：目标成片、镜头拆解、资产清单、生成顺序、备选方案。中文，条目清晰。",
      user: `创作想法：${idea}\n\n上游分析结果：\n${analysis || "（暂无）"}\n\n请给出沟通方案。`,
    });
    res.json({ module: "plan", output: text });
  } catch (error) {
    res.status(502).json({ error: error.message || "PLAN 失败" });
  }
});

app.post("/api/module/assets", async (req, res) => {
  try {
    const config = requireBanana(res);
    if (!config) return;
    const prompt = String(req.body?.prompt || "").trim();
    const aspectRatio = req.body?.aspectRatio || "16:9";
    if (!prompt) return res.status(400).json({ error: "请输入资产/参考图提示词" });

    const result = await generateImage(config, { prompt, aspectRatio });
    res.json({ module: "assets", ...result });
  } catch (error) {
    res.status(502).json({ error: error.message || "ASSETS 出图失败" });
  }
});

app.post("/api/module/prompt", async (req, res) => {
  try {
    const config = requireBanana(res);
    if (!config) return;
    const idea = String(req.body?.idea || "").trim();
    const plan = String(req.body?.plan || "").trim();
    const analysis = String(req.body?.analysis || "").trim();
    if (!idea) return res.status(400).json({ error: "请输入需求" });

    const { text } = await chatCompletion(config, {
      system:
        "你是 AI 视频提示词工程师。输出两段：IMAGE_PROMPT 与 VIDEO_PROMPT。要求电影感、可直接用于生成，不要解释。",
      user: `想法：${idea}\n分析：${analysis || "无"}\n方案：${plan || "无"}\n请输出最终提示词。`,
    });
    res.json({ module: "prompt", output: text });
  } catch (error) {
    res.status(502).json({ error: error.message || "PROMPT 失败" });
  }
});

app.post("/api/module/generate", async (req, res) => {
  try {
    const config = getConfig();
    const {
      prompt,
      provider = "banana",
      aspectRatio = "16:9",
      duration = 5,
      referenceImage,
      referenceImageUrl,
    } = req.body || {};

    if (!prompt) return res.status(400).json({ error: "缺少视频提示词" });

    if (provider === "jimeng") {
      if (!hasJimengKeys(config)) {
        return res.status(400).json({
          error: "请先连接即梦 / 火山 AK/SK",
          code: "JIMENG_SETUP_REQUIRED",
        });
      }
      const result = await createJimengTask(config, {
        prompt,
        aspectRatio,
        duration,
        imageUrl: referenceImageUrl || referenceImage,
      });
      return res.json({ module: "generate", provider: "jimeng", ...result });
    }

    if (!hasBananaKey(config)) {
      return res.status(400).json({
        error: "请先连接 147AI API 令牌",
        code: "SETUP_REQUIRED",
      });
    }

    const result = await createVideo(config, {
      prompt,
      aspectRatio,
      duration,
      referenceImage,
      referenceImageUrl,
    });
    res.json({ module: "generate", provider: "banana", ...result });
  } catch (error) {
    res.status(502).json({ error: error.message || "GENERATE 失败" });
  }
});

app.get("/api/module/generate/:taskId", async (req, res) => {
  try {
    const config = getConfig();
    const provider = String(req.query.provider || "banana");
    if (provider === "jimeng") {
      if (!hasJimengKeys(config)) {
        return res.status(400).json({ error: "即梦密钥未配置" });
      }
      const result = await getJimengResult(config, req.params.taskId);
      return res.json({ provider: "jimeng", ...result });
    }
    if (!hasBananaKey(config)) {
      return res.status(400).json({ error: "147AI 未配置" });
    }
    const result = await getVideoStatus(config, req.params.taskId);
    const videoUrl = resolveVideoUrl(config, result);
    res.json({ provider: "banana", ...result, videoUrl });
  } catch (error) {
    res.status(502).json({ error: error.message || "查询生成任务失败" });
  }
});

if (isProd) {
  const dist = path.join(root, "dist");
  app.use(express.static(dist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) return next();
    res.sendFile(path.join(dist, "index.html"));
  });
}

app.listen(port, "127.0.0.1", () => {
  console.log(`[desk] API listening on http://127.0.0.1:${port}`);
  if (!fs.existsSync(path.join(root, ".data"))) {
    fs.mkdirSync(path.join(root, ".data"), { recursive: true });
  }
});
