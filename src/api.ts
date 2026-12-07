export type SetupStatus = {
  configured: boolean;
  bananaReady: boolean;
  jimengReady: boolean;
  bananaBaseUrl: string;
  bananaApiKey: string;
  jimengAccessKey: string;
  jimengSecretKey: string;
  imageModel: string;
  videoModel: string;
};

export type Scene = {
  id: string;
  index: number;
  title: string;
  beat: string;
  imagePrompt: string;
  videoPrompt: string;
  status: string;
  imageUrl?: string;
  videoUrl?: string;
  taskId?: string;
  videoStatus?: string;
  progress?: number;
};

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
    ...init,
  });
  const json = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(json.error || `请求失败 (${response.status})`);
  }
  return json as T;
}

export function fetchSetup() {
  return request<SetupStatus>("/api/setup");
}

export function saveSetup(body: Record<string, string>) {
  return request<{ ok: boolean; configured: boolean; bananaReady: boolean; jimengReady: boolean }>(
    "/api/setup",
    { method: "POST", body: JSON.stringify(body) },
  );
}

export function createStoryboard(idea: string, sceneCount: number, aspectRatio: string) {
  return request<{ scenes: Scene[] }>("/api/pipeline/storyboard", {
    method: "POST",
    body: JSON.stringify({ idea, sceneCount, aspectRatio }),
  });
}

export function generateSceneImage(payload: {
  prompt: string;
  aspectRatio: string;
  referenceImage?: string;
}) {
  return request<{ imageUrl: string }>("/api/pipeline/image", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function submitVideo(payload: {
  prompt: string;
  provider: "banana" | "jimeng";
  aspectRatio: string;
  duration: number;
  referenceImage?: string;
  referenceImageUrl?: string;
}) {
  return request<{ taskId: string; status: string; progress?: number }>("/api/pipeline/video", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function pollVideo(taskId: string, provider: "banana" | "jimeng") {
  return request<{
    status: string;
    progress?: number;
    videoUrl?: string;
  }>(`/api/pipeline/video/${encodeURIComponent(taskId)}?provider=${provider}`);
}
