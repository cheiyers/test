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
} from "./config.js";
import { generateImage, createVideo, getVideoStatus, resolveVideoUrl } from "./providers/banana.js";
import { createJimengTask, getJimengResult } from "./providers/jimeng.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const isProd = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT || 8787);

const app = express();
app.use(cors());
app.use(express.json({ limit: "25mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "chengpian-studio" });
});

app.get("/api/setup", (_req, res) => {
  const config = getConfig();
  res.json({
    configured: hasBananaKey(config),
    bananaReady: hasBananaKey(config),
    jimengReady: hasJimengKeys(config),
    bananaBaseUrl: config.bananaBaseUrl,
    bananaApiKey: maskSecret(config.bananaApiKey),
    jimengAccessKey: maskSecret(config.jimengAccessKey),
    jimengSecretKey: maskSecret(config.jimengSecretKey),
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
      imageModel: body.imageModel,
      videoModel: body.videoModel,
    });
    res.json({
      ok: true,
      configured: hasBananaKey(next),
      bananaReady: hasBananaKey(next),
      jimengReady: hasJimengKeys(next),
    });
  } catch (error) {
    res.status(400).json({ error: error.message || "保存配置失败" });
  }
});

app.post("/api/pipeline/storyboard", async (req, res) => {
  try {
    const { idea, sceneCount = 4, aspectRatio = "16:9" } = req.body || {};
    if (!idea || !String(idea).trim()) {
      return res.status(400).json({ error: "请先填写创作主题或脚本" });
    }
    const count = Math.min(Math.max(Number(sceneCount) || 4, 1), 6);
    const scenes = buildStoryboard(String(idea).trim(), count, aspectRatio);
    res.json({ scenes });
  } catch (error) {
    res.status(500).json({ error: error.message || "分镜生成失败" });
  }
});

app.post("/api/pipeline/image", async (req, res) => {
  try {
    const config = getConfig();
    if (!hasBananaKey(config)) {
      return res.status(400).json({
        error: "请先在「首次配置」中填写 147AI / Banana API Key",
        code: "SETUP_REQUIRED",
      });
    }
    const { prompt, aspectRatio = "16:9", referenceImage } = req.body || {};
    if (!prompt) {
      return res.status(400).json({ error: "缺少出图提示词" });
    }
    const result = await generateImage(config, {
      prompt,
      aspectRatio,
      referenceImage,
    });
    res.json(result);
  } catch (error) {
    res.status(502).json({ error: error.message || "出图失败" });
  }
});

app.post("/api/pipeline/video", async (req, res) => {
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

    if (!prompt) {
      return res.status(400).json({ error: "缺少视频提示词" });
    }

    if (provider === "jimeng") {
      if (!hasJimengKeys(config)) {
        return res.status(400).json({
          error: "即梦 / 火山引擎密钥尚未配置，请先在首次配置中填写 AK/SK",
          code: "JIMENG_SETUP_REQUIRED",
        });
      }
      const result = await createJimengTask(config, {
        prompt,
        aspectRatio,
        duration,
        imageUrl: referenceImageUrl || referenceImage,
      });
      return res.json({ provider: "jimeng", ...result });
    }

    if (!hasBananaKey(config)) {
      return res.status(400).json({
        error: "请先在「首次配置」中填写 147AI / Banana API Key",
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
    res.json({ provider: "banana", ...result });
  } catch (error) {
    res.status(502).json({ error: error.message || "视频任务提交失败" });
  }
});

app.get("/api/pipeline/video/:taskId", async (req, res) => {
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
      return res.status(400).json({ error: "Banana API Key 未配置" });
    }
    const result = await getVideoStatus(config, req.params.taskId);
    const videoUrl = resolveVideoUrl(config, result);
    res.json({ provider: "banana", ...result, videoUrl });
  } catch (error) {
    res.status(502).json({ error: error.message || "查询任务失败" });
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
  console.log(`[chengpian] API listening on http://127.0.0.1:${port}`);
  if (!fs.existsSync(path.join(root, ".data"))) {
    fs.mkdirSync(path.join(root, ".data"), { recursive: true });
  }
});

function buildStoryboard(idea, count, aspectRatio) {
  const beats = [
    "开场定场，建立世界观与主视觉",
    "引入主体动作，镜头缓慢推进",
    "情节转折或情绪升温",
    "高潮动作与光影变化",
    "收束构图，留下余韵",
    "尾声空镜或品牌落版空间",
  ];

  return Array.from({ length: count }, (_, index) => {
    const beat = beats[index] || `镜头 ${index + 1}`;
    const imagePrompt = [
      `电影级分镜第 ${index + 1} 镜，画幅 ${aspectRatio}`,
      `主题：${idea}`,
      `画面重点：${beat}`,
      "统一角色与色调，真实光影，细节清晰，适合后续图生视频",
      "不要字幕，不要水印，不要边框",
    ].join("。");

    const videoPrompt = [
      `基于第 ${index + 1} 镜画面继续运动`,
      idea,
      beat,
      "镜头平滑、节奏自然、电影感运镜",
    ].join("，");

    return {
      id: `scene-${index + 1}`,
      index: index + 1,
      title: `镜头 ${index + 1}`,
      beat,
      imagePrompt,
      videoPrompt,
      status: "pending",
    };
  });
}
