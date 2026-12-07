export type Capabilities = {
  chat: boolean;
  image: boolean;
  video: boolean;
  bananaReady: boolean;
  jimengReady: boolean;
};

export type SetupStatus = {
  configured: boolean;
  bananaReady: boolean;
  jimengReady: boolean;
  capabilities: Capabilities;
  bananaBaseUrl: string;
  bananaApiKey: string;
  jimengAccessKey: string;
  jimengSecretKey: string;
  chatModel: string;
  imageModel: string;
  videoModel: string;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = new Error(json.error || `请求失败 (${response.status})`) as Error & {
      code?: string;
    };
    err.code = json.code;
    throw err;
  }
  return json as T;
}

export function fetchSetup() {
  return request<SetupStatus>("/api/setup");
}

export function saveSetup(body: Record<string, string>) {
  return request<{
    ok: boolean;
    configured: boolean;
    bananaReady: boolean;
    jimengReady: boolean;
    capabilities: Capabilities;
  }>("/api/setup", { method: "POST", body: JSON.stringify(body) });
}

export function runAnalyze(idea: string) {
  return request<{ output: string }>("/api/module/analyze", {
    method: "POST",
    body: JSON.stringify({ idea }),
  });
}

export function runPlan(idea: string, analysis: string) {
  return request<{ output: string }>("/api/module/plan", {
    method: "POST",
    body: JSON.stringify({ idea, analysis }),
  });
}

export function runAssets(prompt: string, aspectRatio: string) {
  return request<{ imageUrl: string }>("/api/module/assets", {
    method: "POST",
    body: JSON.stringify({ prompt, aspectRatio }),
  });
}

export function runPrompt(idea: string, analysis: string, plan: string) {
  return request<{ output: string }>("/api/module/prompt", {
    method: "POST",
    body: JSON.stringify({ idea, analysis, plan }),
  });
}

export function runGenerate(payload: {
  prompt: string;
  provider: "banana" | "jimeng";
  aspectRatio: string;
  duration: number;
  referenceImage?: string;
}) {
  return request<{ taskId: string; status: string; progress?: number; provider: string }>(
    "/api/module/generate",
    { method: "POST", body: JSON.stringify(payload) },
  );
}

export function pollGenerate(taskId: string, provider: "banana" | "jimeng") {
  return request<{ status: string; progress?: number; videoUrl?: string }>(
    `/api/module/generate/${encodeURIComponent(taskId)}?provider=${provider}`,
  );
}
