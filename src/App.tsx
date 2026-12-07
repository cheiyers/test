import { useEffect, useMemo, useState } from "react";
import {
  Scene,
  SetupStatus,
  createStoryboard,
  fetchSetup,
  generateSceneImage,
  pollVideo,
  saveSetup,
  submitVideo,
} from "./api";
import { SetupModal } from "./SetupModal";

type View = "landing" | "studio";
type Step = 1 | 2 | 3 | 4;

const DEFAULT_SETUP: SetupStatus = {
  configured: false,
  bananaReady: false,
  jimengReady: false,
  bananaBaseUrl: "https://api.147ai.cn",
  bananaApiKey: "",
  jimengAccessKey: "",
  jimengSecretKey: "",
  imageModel: "gemini-2.5-flash-image-preview",
  videoModel: "Seedance-2.0-fast-480p",
};

export default function App() {
  const [view, setView] = useState<View>("landing");
  const [setup, setSetup] = useState<SetupStatus>(DEFAULT_SETUP);
  const [showSetup, setShowSetup] = useState(false);
  const [toast, setToast] = useState("");
  const [step, setStep] = useState<Step>(1);
  const [idea, setIdea] = useState("雨夜霓虹巷口，一名穿风衣的侦探循着脚步声向前走，电影感");
  const [sceneCount, setSceneCount] = useState(3);
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [duration, setDuration] = useState(5);
  const [provider, setProvider] = useState<"banana" | "jimeng">("banana");
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetchSetup()
      .then((status) => {
        setSetup(status);
        if (!status.configured) {
          // First visit: keep landing, but mark that setup is needed
        }
      })
      .catch(() => {
        /* server may still be booting */
      });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3200);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const readyLabel = useMemo(() => {
    if (setup.bananaReady && setup.jimengReady) return "147AI + 即梦已就绪";
    if (setup.bananaReady) return "147AI 已就绪 · 即梦待配置";
    return "首次使用请先配置密钥";
  }, [setup]);

  async function refreshSetup() {
    const status = await fetchSetup();
    setSetup(status);
    return status;
  }

  async function handleSaveSetup(values: Record<string, string>) {
    await saveSetup(values);
    const status = await refreshSetup();
    setShowSetup(false);
    setToast(status.bananaReady ? "配置已保存，可以开始创作" : "已保存，仍需填写有效的 147AI Key");
  }

  function ensureReady() {
    if (!setup.bananaReady && provider === "banana") {
      setShowSetup(true);
      setError("第一次使用需要先填写 147AI / Banana API Key");
      return false;
    }
    if (provider === "jimeng" && !setup.jimengReady) {
      setShowSetup(true);
      setError("使用即梦通道前，请先填写火山引擎 AK/SK");
      return false;
    }
    return true;
  }

  async function handleBuildStoryboard() {
    setError("");
    setBusy("正在拆分分镜…");
    try {
      const { scenes: next } = await createStoryboard(idea, sceneCount, aspectRatio);
      setScenes(next);
      setStep(2);
      setToast(`已生成 ${next.length} 个镜头`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "分镜失败");
    } finally {
      setBusy("");
    }
  }

  async function handleGenerateImages() {
    if (!ensureReady()) return;
    setError("");
    setBusy("正在批量出图…");
    try {
      const next = [...scenes];
      for (let i = 0; i < next.length; i += 1) {
        setBusy(`正在出图 ${i + 1}/${next.length}…`);
        const result = await generateSceneImage({
          prompt: next[i].imagePrompt,
          aspectRatio,
        });
        next[i] = {
          ...next[i],
          imageUrl: result.imageUrl,
          status: "imaged",
        };
        setScenes([...next]);
      }
      setStep(3);
      setToast("分镜图已全部生成");
    } catch (err) {
      setError(err instanceof Error ? err.message : "出图失败");
    } finally {
      setBusy("");
    }
  }

  async function waitForVideo(taskId: string, onProgress: (p: number, status: string) => void) {
    for (let attempt = 0; attempt < 90; attempt += 1) {
      const result = await pollVideo(taskId, provider);
      onProgress(result.progress || 0, result.status);
      if (["completed", "succeeded"].includes(result.status) && result.videoUrl) {
        return result.videoUrl;
      }
      if (["failed", "cancelled"].includes(result.status)) {
        throw new Error(`视频生成失败：${result.status}`);
      }
      await sleep(4000);
    }
    throw new Error("视频生成超时，请稍后在任务中重试");
  }

  async function handleGenerateVideos() {
    if (!ensureReady()) return;
    setError("");
    setBusy("正在提交视频任务…");
    try {
      const next = [...scenes];
      for (let i = 0; i < next.length; i += 1) {
        if (!next[i].imageUrl) {
          throw new Error(`镜头 ${i + 1} 还没有图片，请先完成出图`);
        }
        setBusy(`提交视频 ${i + 1}/${next.length}…`);
        const created = await submitVideo({
          prompt: next[i].videoPrompt,
          provider,
          aspectRatio,
          duration,
          referenceImage: next[i].imageUrl,
        });
        next[i] = {
          ...next[i],
          taskId: created.taskId,
          videoStatus: created.status,
          progress: created.progress || 0,
          status: "rendering",
        };
        setScenes([...next]);

        setBusy(`渲染视频 ${i + 1}/${next.length}…`);
        const videoUrl = await waitForVideo(created.taskId, (progress, status) => {
          next[i] = { ...next[i], progress, videoStatus: status };
          setScenes([...next]);
        });
        next[i] = {
          ...next[i],
          videoUrl,
          progress: 100,
          videoStatus: "completed",
          status: "done",
        };
        setScenes([...next]);
      }
      setStep(4);
      setToast("成片已生成，可直接预览下载");
    } catch (err) {
      setError(err instanceof Error ? err.message : "视频生成失败");
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#top" onClick={() => setView("landing")}>
          <span className="brand-mark">成片台</span>
          <span className="brand-sub">AI Video Pipeline</span>
        </a>
        <div className="top-actions">
          <span className={`status-pill ${setup.bananaReady ? "" : "warn"}`}>{readyLabel}</span>
          <button className="btn btn-ghost" type="button" onClick={() => setShowSetup(true)}>
            首次配置
          </button>
          {view === "landing" ? (
            <button
              className="btn btn-primary"
              type="button"
              onClick={() => setView("studio")}
            >
              开始创作
            </button>
          ) : (
            <button className="btn btn-teal" type="button" onClick={() => setView("landing")}>
              回首页
            </button>
          )}
        </div>
      </header>

      {view === "landing" ? (
        <section className="hero" id="top">
          <div className="hero-stage" aria-hidden="true" />
          <div className="hero-content">
            <p className="hero-brand">成片台</p>
            <h1 className="hero-title">一条龙完成 AI 视频创作</h1>
            <p className="hero-copy">
              把 147AI 出图与即梦/Seedance 出视频接到同一条流水线：写想法、拆分镜、出图、出片。
            </p>
            <div className="hero-cta">
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => setView("studio")}
              >
                进入创作台
              </button>
              <button className="btn btn-ghost" type="button" onClick={() => setShowSetup(true)} style={{ color: "#f4fffb", borderColor: "rgba(244,255,251,0.35)" }}>
                配置 API
              </button>
            </div>
          </div>
        </section>
      ) : (
        <main className="studio">
          <div className="studio-head">
            <div>
              <h1>创作流水线</h1>
              <p>构思 → 分镜出图 → 图生视频 → 成片预览</p>
            </div>
            {busy ? <span className="status-pill">{busy}</span> : null}
          </div>

          <div className="steps" aria-label="流程步骤">
            {[
              ["1", "构思脚本"],
              ["2", "分镜出图"],
              ["3", "生成视频"],
              ["4", "成片下载"],
            ].map(([n, label], idx) => (
              <div key={n} className={`step ${step === idx + 1 ? "active" : ""}`}>
                <strong>0{n}</strong>
                {label}
              </div>
            ))}
          </div>

          <section className="panel">
            <h2>01 · 创作主题</h2>
            <p className="hint">输入你想拍的内容。系统会自动拆成多镜，再串起出图与出视频。</p>
            <div className="field-grid">
              <div className="field">
                <label htmlFor="idea">主题 / 脚本</label>
                <textarea
                  id="idea"
                  value={idea}
                  onChange={(e) => setIdea(e.target.value)}
                  placeholder="描述风格、人物、场景与情绪"
                />
              </div>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="sceneCount">镜头数</label>
                  <select
                    id="sceneCount"
                    value={sceneCount}
                    onChange={(e) => setSceneCount(Number(e.target.value))}
                  >
                    {[2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} 镜
                      </option>
                    ))}
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="aspect">画幅</label>
                  <select
                    id="aspect"
                    value={aspectRatio}
                    onChange={(e) => setAspectRatio(e.target.value)}
                  >
                    <option value="16:9">16:9 横屏</option>
                    <option value="9:16">9:16 竖屏</option>
                    <option value="1:1">1:1 方形</option>
                  </select>
                </div>
              </div>
              <div className="row-2">
                <div className="field">
                  <label htmlFor="provider">视频通道</label>
                  <select
                    id="provider"
                    value={provider}
                    onChange={(e) => setProvider(e.target.value as "banana" | "jimeng")}
                  >
                    <option value="banana">147AI / Seedance（推荐先用）</option>
                    <option value="jimeng">即梦 / 火山引擎（预留）</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="duration">单镜时长（秒）</label>
                  <select
                    id="duration"
                    value={duration}
                    onChange={(e) => setDuration(Number(e.target.value))}
                  >
                    {[4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n}s
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
            <div className="actions">
              <button className="btn btn-primary" type="button" disabled={!!busy} onClick={handleBuildStoryboard}>
                生成分镜
              </button>
            </div>
          </section>

          {scenes.length > 0 ? (
            <section className="panel">
              <h2>02–04 · 分镜与成片</h2>
              <p className="hint">先批量出图，再按镜头提交图生视频。完成后可直接预览下载。</p>
              <div className="actions" style={{ marginTop: 0, marginBottom: "1rem" }}>
                <button className="btn btn-teal" type="button" disabled={!!busy} onClick={handleGenerateImages}>
                  批量出图
                </button>
                <button className="btn btn-primary" type="button" disabled={!!busy} onClick={handleGenerateVideos}>
                  批量出视频
                </button>
              </div>

              <div className="scene-list">
                {scenes.map((scene) => (
                  <article key={scene.id} className="scene">
                    <div>
                      <h3>
                        {scene.title} · {scene.beat}
                      </h3>
                      <p className="beat">出图与视频提示词已自动写好，可按需微调后重跑。</p>
                      <p className="prompt">{scene.imagePrompt}</p>
                      {typeof scene.progress === "number" ? (
                        <div className="progress" aria-label="生成进度">
                          <span style={{ width: `${Math.max(4, scene.progress)}%` }} />
                        </div>
                      ) : null}
                      <div className="actions">
                        {scene.videoUrl ? (
                          <a className="btn btn-ghost" href={scene.videoUrl} target="_blank" rel="noreferrer">
                            打开视频
                          </a>
                        ) : null}
                      </div>
                    </div>
                    <div className="media-box">
                      {scene.videoUrl ? (
                        <video src={scene.videoUrl} controls playsInline />
                      ) : scene.imageUrl ? (
                        <img src={scene.imageUrl} alt={scene.title} />
                      ) : (
                        <div className="placeholder">等待出图</div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {error ? <p className="error">{error}</p> : null}
        </main>
      )}

      {showSetup ? (
        <SetupModal
          initial={setup}
          onClose={() => setShowSetup(false)}
          onSave={handleSaveSetup}
        />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
