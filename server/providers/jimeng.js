import crypto from "crypto";
import { safeUpstreamError } from "../security.js";

/**
 * Reserved Jimeng / Volcengine Visual API adapter.
 * Uses official async submit + query pattern.
 * Docs: https://docs.volcengine.com/docs/jimeng-ai/
 */

const HOST = "visual.volcengineapi.com";
const REGION = "cn-north-1";
const SERVICE = "cv";

export async function createJimengTask(config, { prompt, imageUrl, duration = 5 }) {
  const body = {
    req_key: "jimeng_t2v_v30",
    prompt,
    frames: duration >= 8 ? 241 : 121,
  };

  if (imageUrl) {
    if (String(imageUrl).startsWith("data:")) {
      body.binary_data_base64 = [stripDataUrl(imageUrl)];
      body.req_key = "jimeng_i2v_first_v30";
    } else {
      body.image_urls = [imageUrl];
      body.req_key = "jimeng_i2v_first_v30";
    }
  }

  const json = await signedRequest(config, {
    action: "CVSync2AsyncSubmitTask",
    body,
  });

  const taskId = json?.data?.task_id;
  if (!taskId) {
    throw new Error(json?.message || "即梦任务提交失败，请检查 AK/SK 与开通状态");
  }

  return {
    taskId,
    status: "queued",
    progress: 0,
  };
}

export async function getJimengResult(config, taskId) {
  const json = await signedRequest(config, {
    action: "CVSync2AsyncGetResult",
    body: {
      req_key: "jimeng_t2v_v30",
      task_id: taskId,
    },
  });

  const statusRaw = json?.data?.status || "";
  const mapped =
    statusRaw === "done"
      ? "completed"
      : statusRaw === "generating"
        ? "in_progress"
        : statusRaw === "in_queue"
          ? "queued"
          : statusRaw || "queued";

  const videoUrl =
    json?.data?.video_url ||
    json?.data?.aigc_video_url ||
    json?.data?.resp_data?.video_url ||
    "";

  return {
    taskId,
    status: mapped,
    progress: mapped === "completed" ? 100 : mapped === "in_progress" ? 55 : 10,
    videoUrl: /^https:\/\//i.test(String(videoUrl || "")) ? videoUrl : "",
  };
}

async function signedRequest(config, { action, body }) {
  const method = "POST";
  const version = "2022-08-31";
  const query = `Action=${action}&Version=${version}`;
  const payload = JSON.stringify(body);
  const now = new Date();
  const amzDate = toAmzDate(now);
  const dateStamp = amzDate.slice(0, 8);
  const contentType = "application/json";
  const payloadHash = sha256Hex(payload);

  const canonicalHeaders =
    `content-type:${contentType}\n` +
    `host:${HOST}\n` +
    `x-content-sha256:${payloadHash}\n` +
    `x-date:${amzDate}\n`;
  const signedHeaders = "content-type;host;x-content-sha256;x-date";
  const canonicalRequest = [
    method,
    "/",
    query,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${REGION}/${SERVICE}/request`;
  const stringToSign = [
    "HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSigningKey(
    config.jimengSecretKey,
    dateStamp,
    REGION,
    SERVICE,
  );
  const signature = crypto
    .createHmac("sha256", signingKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization =
    `HMAC-SHA256 Credential=${config.jimengAccessKey}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(`https://${HOST}/?${query}`, {
    method,
    headers: {
      "Content-Type": contentType,
      Host: HOST,
      "X-Date": amzDate,
      "X-Content-Sha256": payloadHash,
      Authorization: authorization,
    },
    body: payload,
    redirect: "error",
    signal: AbortSignal.timeout(45000),
  });

  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error(safeUpstreamError(response.status));
  }

  if (!response.ok || (json.code && json.code !== 10000 && json.status !== 10000)) {
    throw new Error(safeUpstreamError(response.status));
  }
  return json;
}

function jsonResponseError(json) {
  if (typeof json === "string") return json;
  return json?.ResponseMetadata?.Error?.Message || "";
}

function stripDataUrl(dataUrl) {
  const idx = String(dataUrl).indexOf("base64,");
  return idx >= 0 ? dataUrl.slice(idx + 7) : dataUrl;
}

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function getSigningKey(secretKey, dateStamp, region, service) {
  const kDate = crypto
    .createHmac("sha256", secretKey)
    .update(dateStamp, "utf8")
    .digest();
  const kRegion = crypto.createHmac("sha256", kDate).update(region, "utf8").digest();
  const kService = crypto.createHmac("sha256", kRegion).update(service, "utf8").digest();
  return crypto.createHmac("sha256", kService).update("request", "utf8").digest();
}

function toAmzDate(date) {
  return date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
}
