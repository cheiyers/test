export type Capabilities = {
  chat: boolean;
  image: boolean;
  video: boolean;
  bananaReady: boolean;
  jimengReady: boolean;
  customReady?: boolean;
  modules?: Record<
    string,
    {
      provider: string;
      ready: boolean;
      model?: string;
    }
  >;
};

export type ProviderName = "banana" | "jimeng" | "custom" | "pollinations" | "local_motion";

export type ModuleBindings = Record<
  "analyze" | "plan" | "assets" | "prompt" | "generate",
  { provider: ProviderName; model: string }
>;

export type ProvidersPublic = {
  banana: {
    baseUrl: string;
    apiKey: string;
    chatModel: string;
    imageModel: string;
    videoModel: string;
  };
  jimeng: {
    accessKey: string;
    secretKey: string;
  };
  custom: {
    baseUrl: string;
    apiKey: string;
    chatModel: string;
    imageModel: string;
    videoModel: string;
  };
};

export type User = {
  id: string;
  email: string;
  name: string;
  createdAt?: string;
};

export type SetupStatus = {
  configured: boolean;
  bananaReady: boolean;
  jimengReady: boolean;
  customReady?: boolean;
  capabilities: Capabilities;
  providers: ProvidersPublic;
  moduleBindings: ModuleBindings;
  bananaBaseUrl: string;
  bananaApiKey: string;
  jimengAccessKey: string;
  jimengSecretKey: string;
  chatModel: string;
  imageModel: string;
  videoModel: string;
};

const SESSION_KEY = "desk_session_token";

export function getStoredSessionToken() {
  try {
    return localStorage.getItem(SESSION_KEY) || "";
  } catch {
    return "";
  }
}

export function setStoredSessionToken(token: string) {
  try {
    if (token) localStorage.setItem(SESSION_KEY, token);
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore storage failures
  }
}

export function clearStoredSessionToken() {
  setStoredSessionToken("");
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const token = getStoredSessionToken();
  const response = await fetch(url, {
    credentials: "include",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { "x-desk-session": token } : {}),
      ...(init?.headers || {}),
    },
  });
  const contentType = response.headers.get("content-type") || "";
  const json = contentType.includes("application/json")
    ? await response.json().catch(() => ({}))
    : {};
  if (!response.ok) {
    const fallback =
      response.status === 404
        ? "接口未找到 (404)。请确认应用已重新发布且服务端已启动"
        : `请求失败 (${response.status})${contentType.includes("json") ? "" : "：服务未返回 JSON"}`;
    const err = new Error((json as { error?: string }).error || fallback) as Error & {
      code?: string;
      status?: number;
    };
    err.code = (json as { code?: string }).code;
    err.status = response.status;
    throw err;
  }
  const payload = json as T & { token?: string };
  if (payload && typeof payload === "object" && "token" in payload && payload.token) {
    setStoredSessionToken(String(payload.token));
  }
  return payload as T;
}

export async function fetchMe() {
  try {
    return await request<{ user: User | null }>("/api/me");
  } catch (err) {
    const status = (err as { status?: number })?.status;
    const code = (err as { code?: string })?.code;
    const message = err instanceof Error ? err.message : "";
    // Unauthenticated / apps-gate noise should not hard-fail desk bootstrap.
    if (
      status === 401 ||
      code === "UNAUTHORIZED" ||
      /sign_in_required|请先登录|请先进入/.test(message)
    ) {
      return { user: null };
    }
    throw err;
  }
}

export function enterDesk() {
  return request<{ ok: boolean; user: User; token?: string; via?: string; guest?: boolean }>(
    "/api/auth/enter",
    { method: "POST", body: "{}" },
  );
}

export function enterAsGuest() {
  return request<{ ok: boolean; user: User; token?: string }>("/api/auth/guest", {
    method: "POST",
    body: "{}",
  });
}

export function enterWithCursor() {
  return request<{ ok: boolean; user: User; token?: string; guest?: boolean }>("/api/auth/cursor", {
    method: "POST",
    body: "{}",
  });
}

export function logout() {
  return request<{ ok: boolean }>("/api/auth/logout", { method: "POST", body: "{}" }).finally(() => {
    clearStoredSessionToken();
  });
}

export function fetchSetup() {
  return request<SetupStatus>("/api/setup");
}

export function saveSetup(body: Record<string, unknown>) {
  return request<{
    ok: boolean;
    configured: boolean;
    bananaReady: boolean;
    jimengReady: boolean;
    customReady?: boolean;
    capabilities: Capabilities;
    moduleBindings: ModuleBindings;
  }>("/api/setup", { method: "POST", body: JSON.stringify(body) });
}

export function fetchShots<T = unknown>() {
  return request<{ shots: T[] }>("/api/shots");
}

export function saveShots<T = unknown>(shots: T[]) {
  return request<{ shots: T[] }>("/api/shots", {
    method: "PUT",
    body: JSON.stringify({ shots }),
  });
}

export function runAnalyze(idea: string, referenceNote?: string) {
  return request<{ output: string; provider?: string }>("/api/module/analyze", {
    method: "POST",
    body: JSON.stringify({ idea, referenceNote }),
  });
}

export function runPlan(idea: string, analysis: string, referenceNote?: string) {
  return request<{ output: string; provider?: string }>("/api/module/plan", {
    method: "POST",
    body: JSON.stringify({ idea, analysis, referenceNote }),
  });
}

export function runAssets(prompt: string, aspectRatio: string, referenceImage?: string) {
  return request<{ imageUrl: string; provider?: string }>("/api/module/assets", {
    method: "POST",
    body: JSON.stringify({ prompt, aspectRatio, referenceImage }),
  });
}

export function runPrompt(idea: string, analysis: string, plan: string) {
  return request<{ output: string; provider?: string }>("/api/module/prompt", {
    method: "POST",
    body: JSON.stringify({ idea, analysis, plan }),
  });
}

export function runGenerate(payload: {
  prompt: string;
  provider?: ProviderName;
  aspectRatio: string;
  duration: number;
  referenceImage?: string;
}) {
  return request<{
    taskId: string;
    status: string;
    progress?: number;
    provider: string;
    videoUrl?: string;
  }>("/api/module/generate", { method: "POST", body: JSON.stringify(payload) });
}

export function pollGenerate(taskId: string, provider: ProviderName) {
  const q = provider === "custom" || provider === "local_motion" || provider === "pollinations" ? "banana" : provider;
  return request<{ status: string; progress?: number; videoUrl?: string }>(
    `/api/module/generate/${encodeURIComponent(taskId)}?provider=${q}`,
  );
}
