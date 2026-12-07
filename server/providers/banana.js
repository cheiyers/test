const ASPECT_TO_SIZE = {
  "1:1": "1024x1024",
  "16:9": "1536x1024",
  "9:16": "1024x1536",
  "4:3": "1536x1024",
  "3:4": "1024x1536",
};

function authHeaders(config) {
  return {
    Authorization: `Bearer ${config.bananaApiKey}`,
    "Content-Type": "application/json",
  };
}

function base(config) {
  return String(config.bananaBaseUrl || "https://api.147ai.cn").replace(/\/$/, "");
}

async function readError(response) {
  const text = await response.text();
  try {
    const json = JSON.parse(text);
    return (
      json.error?.message ||
      json.message ||
      json.error ||
      text ||
      `HTTP ${response.status}`
    );
  } catch {
    return text || `HTTP ${response.status}`;
  }
}

export async function generateImage(config, { prompt, aspectRatio, referenceImage }) {
  // Prefer Gemini-compatible generateContent on banana image lane when model looks like gemini
  if (String(config.imageModel).includes("gemini") || String(config.imageModel).includes("banana")) {
    return generateGeminiImage(config, { prompt, aspectRatio, referenceImage });
  }
  return generateOpenAIImage(config, { prompt, aspectRatio });
}

async function generateGeminiImage(config, { prompt, aspectRatio, referenceImage }) {
  const model = config.imageModel || "gemini-2.5-flash-image-preview";
  const url = `${base(config)}/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const parts = [];

  if (referenceImage) {
    const { mimeType, data } = splitDataUrl(referenceImage);
    parts.push({ inlineData: { mimeType, data } });
  }
  parts.push({ text: prompt });

  const body = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      responseModalities: ["IMAGE", "TEXT"],
      imageConfig: {
        aspectRatio: aspectRatio || "16:9",
      },
    },
  };

  const response = await fetch(url, {
    method: "POST",
    headers: authHeaders(config),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    // Fallback to OpenAI images endpoint if gemini route unavailable
    if (response.status === 404 || response.status === 400) {
      return generateOpenAIImage(config, { prompt, aspectRatio });
    }
    throw new Error(await readError(response));
  }

  const json = await response.json();
  const inline = findInlineImage(json);
  if (!inline) {
    throw new Error("模型未返回图片，请调整提示词后重试");
  }
  const mimeType = inline.mimeType || "image/png";
  const dataUrl = `data:${mimeType};base64,${inline.data}`;
  return {
    imageUrl: dataUrl,
    mimeType,
    model,
    provider: "banana-gemini",
  };
}

async function generateOpenAIImage(config, { prompt, aspectRatio }) {
  const model = config.imageModel || "gpt-image-2";
  const url = `${base(config)}/v1/images/generations`;
  const body = {
    model,
    prompt,
    size: ASPECT_TO_SIZE[aspectRatio] || "1536x1024",
    n: 1,
  };

  const response = await fetch(url, {
    method: "POST",
    headers: authHeaders(config),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const json = await response.json();
  const item = json.data?.[0];
  if (!item) {
    throw new Error("出图接口未返回结果");
  }
  if (item.b64_json) {
    return {
      imageUrl: `data:image/png;base64,${item.b64_json}`,
      mimeType: "image/png",
      model,
      provider: "banana-openai-image",
    };
  }
  if (item.url) {
    return {
      imageUrl: item.url,
      mimeType: "image/png",
      model,
      provider: "banana-openai-image",
    };
  }
  throw new Error("出图结果缺少图片数据");
}

export async function createVideo(config, input) {
  const url = `${base(config)}/v1/videos`;
  const body = {
    model: config.videoModel || "Seedance-2.0-fast-480p",
    prompt: input.prompt,
    aspect_ratio: input.aspectRatio || "16:9",
    duration: Number(input.duration) || 5,
  };

  const refs = [];
  if (input.referenceImageUrl && !String(input.referenceImageUrl).startsWith("data:")) {
    refs.push(input.referenceImageUrl);
  } else if (input.referenceImage) {
    refs.push(input.referenceImage);
  }
  if (refs.length) {
    body.reference_image_urls = refs;
  }

  const response = await fetch(url, {
    method: "POST",
    headers: authHeaders(config),
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    throw new Error(await readError(response));
  }

  const json = await response.json();
  const taskId = json.id || json.task_id;
  if (!taskId) {
    throw new Error("视频任务未返回 task id");
  }
  return {
    taskId,
    status: json.status || "queued",
    progress: json.progress || 0,
    raw: json,
  };
}

export async function getVideoStatus(config, taskId) {
  const url = `${base(config)}/v1/videos/${encodeURIComponent(taskId)}`;
  const response = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${config.bananaApiKey}`,
      Accept: "application/json",
    },
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  return response.json();
}

export function resolveVideoUrl(config, result) {
  if (!result) return "";
  if (result.video_url && /^https?:\/\//.test(result.video_url)) {
    return result.video_url;
  }
  const nested = result.data?.[0]?.url;
  if (nested && /^https?:\/\//.test(nested)) {
    return nested;
  }
  const relative = result.video_url || nested;
  if (relative && String(relative).startsWith("/")) {
    return `${base(config)}${relative}`;
  }
  // Prefer content download endpoint when completed
  const id = result.id || result.task_id;
  if (id && ["completed", "succeeded"].includes(result.status)) {
    return `${base(config)}/v1/videos/${encodeURIComponent(id)}/content`;
  }
  return "";
}

function splitDataUrl(dataUrl) {
  const match = String(dataUrl).match(/^data:([^;]+);base64,(.+)$/);
  if (!match) {
    throw new Error("参考图格式无效，需要 data URL");
  }
  return { mimeType: match[1], data: match[2] };
}

function findInlineImage(payload) {
  const parts =
    payload?.candidates?.[0]?.content?.parts ||
    payload?.candidates?.[0]?.content?.Parts ||
    [];
  for (const part of parts) {
    const inline = part.inlineData || part.inline_data;
    if (inline?.data) {
      return {
        mimeType: inline.mimeType || inline.mime_type || "image/png",
        data: inline.data,
      };
    }
  }
  return null;
}

export async function chatCompletion(config, { system, user, temperature = 0.7 }) {
  const url = `${base(config)}/v1/chat/completions`;
  const body = {
    model: config.chatModel || "gpt-4o-mini",
    temperature,
    messages: [
      ...(system ? [{ role: "system", content: system }] : []),
      { role: "user", content: user },
    ],
  };
  const response = await fetch(url, {
    method: "POST",
    headers: authHeaders(config),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    throw new Error(await readError(response));
  }
  const json = await response.json();
  const text = json.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error("对话接口未返回内容");
  }
  return { text, model: body.model, raw: json };
}
