import { spawn } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import { FFMPEG_JOB_TIMEOUT_MS, withFfmpegSlot } from "../security.js";

const MAX_INPUT_BYTES = 2 * 1024 * 1024; // 2MB still frame

/**
 * Turn a still AI frame into a short cinematic motion clip via ffmpeg zoompan.
 * Used when paid video APIs are unavailable but assets already exist.
 */
export async function createLocalMotionVideo({
  referenceImage,
  duration = 5,
  aspectRatio = "16:9",
}) {
  if (!referenceImage) {
    throw new Error("本地动效合成需要先有 ASSETS 参考图");
  }

  return withFfmpegSlot(async () => {
    const { width, height } = sizeForAspect(aspectRatio);
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "desk-motion-"));
    const outputPath = path.join(tmp, `${crypto.randomUUID()}.mp4`);

    try {
      const { buffer, ext } = decodeDataUrlOrFetch(referenceImage);
      if (buffer.length > MAX_INPUT_BYTES) {
        throw new Error("参考图过大，请压缩后再试本地动效");
      }
      const realInput = path.join(tmp, `frame.${ext}`);
      fs.writeFileSync(realInput, buffer);

      const seconds = Math.min(Math.max(Number(duration) || 5, 3), 8);
      const frames = seconds * 24;
      // Gentle Ken Burns push-in
      const filter =
        `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,` +
        `crop=${width * 2}:${height * 2},` +
        `zoompan=z='min(zoom+0.0015,1.18)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=${width}x${height}:fps=24,` +
        `format=yuv420p`;

      await runFfmpeg(
        [
          "-y",
          "-loop",
          "1",
          "-i",
          realInput,
          "-vf",
          filter,
          "-t",
          String(seconds),
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          "-movflags",
          "+faststart",
          outputPath,
        ],
        FFMPEG_JOB_TIMEOUT_MS,
      );

      const out = fs.readFileSync(outputPath);
      const videoUrl = `data:video/mp4;base64,${out.toString("base64")}`;
      return {
        taskId: `local_${crypto.randomUUID()}`,
        status: "completed",
        progress: 100,
        videoUrl,
        provider: "local_motion",
      };
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });
}

function sizeForAspect(aspectRatio) {
  if (aspectRatio === "9:16") return { width: 720, height: 1280 };
  if (aspectRatio === "1:1") return { width: 720, height: 720 };
  return { width: 1280, height: 720 };
}

function decodeDataUrlOrFetch(input) {
  const match = String(input).match(/^data:([^;]+);base64,(.+)$/);
  if (match) {
    const mime = match[1];
    const ext = mime.includes("png") ? "png" : mime.includes("webp") ? "webp" : "jpg";
    return { buffer: Buffer.from(match[2], "base64"), ext };
  }
  throw new Error("本地动效目前仅支持 data URL 参考图");
}

function runFfmpeg(args, timeoutMs) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error("本地动效合成超时"));
    }, timeoutMs);

    child.stderr.on("data", (chunk) => {
      err += chunk.toString();
      if (err.length > 8000) err = err.slice(-4000);
    });
    child.on("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`本地动效合成失败（${code}）`));
    });
  });
}
