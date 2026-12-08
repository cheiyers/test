/**
 * Free Pollinations Classic APIs (no key required, rate-limited).
 * Chat: POST https://text.pollinations.ai/openai
 * Image: GET  https://image.pollinations.ai/prompt/{prompt}
 */

import { safeUpstreamError } from "../security.js";

function encodePrompt(prompt) {
  return encodeURIComponent(String(prompt).slice(0, 1500));
}

export async function pollinationsChat({ system, user }) {
  const messages = [];
  if (system) messages.push({ role: "system", content: system });
  messages.push({ role: "user", content: user });

  const response = await fetch("https://text.pollinations.ai/openai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, model: "openai" }),
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(safeUpstreamError(response.status));
  const json = await response.json();
  const text = json.choices?.[0]?.message?.content;
  if (!text) throw new Error("Pollinations 对话未返回内容");
  return { text, model: json.model || "pollinations", provider: "pollinations" };
}

export async function pollinationsImage({ prompt, aspectRatio = "16:9", referenceImage }) {
  const size =
    aspectRatio === "9:16"
      ? { width: 432, height: 768 }
      : aspectRatio === "1:1"
        ? { width: 640, height: 640 }
        : { width: 768, height: 432 };

  void referenceImage;

  const url =
    `https://image.pollinations.ai/prompt/${encodePrompt(prompt)}` +
    `?width=${size.width}&height=${size.height}&nologo=true&enhance=true&seed=${Date.now() % 100000}`;

  const response = await fetch(url, {
    method: "GET",
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });
  if (!response.ok) throw new Error(safeUpstreamError(response.status));
  const buffer = Buffer.from(await response.arrayBuffer());
  if (buffer.length < 1000 || buffer.length > 8_000_000) {
    throw new Error("Pollinations 出图结果异常");
  }
  const mimeType = response.headers.get("content-type") || "image/jpeg";
  if (!/^image\//i.test(mimeType)) throw new Error("Pollinations 出图结果异常");
  const imageUrl = `data:${mimeType};base64,${buffer.toString("base64")}`;
  return { imageUrl, mimeType, model: "pollinations", provider: "pollinations" };
}
