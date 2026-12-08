import { useEffect, useMemo, useRef, useState } from "react";
import {
  SetupStatus,
  User,
  enterDesk,
  fetchMe,
  fetchSetup,
  fetchShots,
  logout,
  pollGenerate,
  runAnalyze,
  runAssets,
  runGenerate,
  runPlan,
  runPrompt,
  saveSetup,
  saveShots,
} from "./api";
import { GraphModuleRail } from "./GraphModuleRail";
import { ModuleWorkspace, ModuleId } from "./ModuleWorkspace";
import { SetupModal } from "./SetupModal";
import { TiltMockup } from "./TiltMockup";

type Shot = {
  id: string;
  name: string;
  idea: string;
  analyze: string;
  plan: string;
  assetPrompt: string;
  assetImage?: string;
  assetHistory?: string[];
  uploadImage?: string;
  uploadVideo?: string;
  promptText: string;
  videoPrompt: string;
  videoUrl?: string;
  taskId?: string;
  progress?: number;
  done: Partial<Record<ModuleId, boolean>>;
};

const MODULES: Array<{
  id: ModuleId;
  en: string;
  zh: string;
  desc: string;
  need: "chat" | "image" | "video";
}> = [
  { id: "analyze", en: "ANALYZE", zh: "画面分析", desc: "素材判断 / 风险", need: "chat" },
  { id: "plan", en: "PLAN", zh: "沟通方案", desc: "可行方案 / 备选", need: "chat" },
  { id: "assets", en: "ASSETS", zh: "参考 / 资产", desc: "静帧 / 特效参考", need: "image" },
  { id: "prompt", en: "PROMPT", zh: "Skill 提示词", desc: "成片提示 / 参数", need: "chat" },
  { id: "generate", en: "GENERATE", zh: "平台生成", desc: "提交生成 / 回收", need: "video" },
];

const DEFAULT_SETUP: SetupStatus = {
  configured: false,
  bananaReady: false,
  jimengReady: false,
  customReady: false,
  capabilities: {
    chat: false,
    image: false,
    video: false,
    bananaReady: false,
    jimengReady: false,
    customReady: false,
    modules: {
      analyze: { provider: "banana", ready: false },
      plan: { provider: "banana", ready: false },
      assets: { provider: "banana", ready: false },
      prompt: { provider: "banana", ready: false },
      generate: { provider: "banana", ready: false },
    },
  },
  providers: {
    banana: {
      baseUrl: "https://api.147ai.cn",
      apiKey: "",
      chatModel: "gpt-4o-mini",
      imageModel: "gemini-2.5-flash-image-preview",
      videoModel: "Seedance-2.0-fast-480p",
    },
    jimeng: { accessKey: "", secretKey: "" },
    custom: {
      baseUrl: "https://api.openai.com",
      apiKey: "",
      chatModel: "gpt-4o-mini",
      imageModel: "gpt-image-1",
      videoModel: "sora",
    },
  },
  moduleBindings: {
    analyze: { provider: "banana", model: "" },
    plan: { provider: "banana", model: "" },
    assets: { provider: "banana", model: "" },
    prompt: { provider: "banana", model: "" },
    generate: { provider: "banana", model: "" },
  },
  bananaBaseUrl: "https://api.147ai.cn",
  bananaApiKey: "",
  jimengAccessKey: "",
  jimengSecretKey: "",
  chatModel: "gpt-4o-mini",
  imageModel: "gemini-2.5-flash-image-preview",
  videoModel: "Seedance-2.0-fast-480p",
};

function providerLabel(name?: string) {
  if (name === "jimeng") return "即梦";
  if (name === "custom") return "自定义";
  if (name === "pollinations") return "Pollinations";
  if (name === "local_motion") return "本地动效";
  return "147AI";
}

function createShot(index: number): Shot {
  return {
    id: `shot-${Date.now()}-${index}`,
    name: index === 1 ? "第一镜" : `镜头 ${index}`,
    idea: "雨夜霓虹巷口，一名穿风衣的侦探循着脚步声向前走，电影感",
    analyze: "",
    plan: "",
    assetPrompt: "",
    assetHistory: [],
    promptText: "",
    videoPrompt: "",
    done: {},
  };
}

function downloadDataUrl(dataUrl: string, filename: string) {
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  a.click();
}

function downloadText(text: string, filename: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  downloadDataUrl(url, filename);
  URL.revokeObjectURL(url);
}

function mediaNote(shot: Shot) {
  const bits = [];
  if (shot.uploadImage) bits.push("已上传参考图片");
  if (shot.uploadVideo) bits.push("已上传参考视频");
  return bits.join("；");
}

type DeskProps = {
  onBackHome?: () => void;
};

export default function DeskApp({ onBackHome }: DeskProps) {
  const [bootstrapping, setBootstrapping] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [setup, setSetup] = useState<SetupStatus>(DEFAULT_SETUP);
  const [showSetup, setShowSetup] = useState(false);
  const [active, setActive] = useState<ModuleId>("plan");
  const [shots, setShotList] = useState<Shot[]>([createShot(1)]);
  const [shotIndex, setShotIndex] = useState(0);
  const [aspectRatio, setAspectRatio] = useState("16:9");
  const [duration, setDuration] = useState(5);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [draft, setDraft] = useState("直接生成一条雨夜街道");
  const [showLogs, setShowLogs] = useState(false);
  const persistReady = useRef(false);

  const shot = shots[shotIndex] || shots[0];

  async function loadDeskData() {
    const [status, shotRes] = await Promise.all([fetchSetup(), fetchShots<Shot>()]);
    setSetup(status);
    if (shotRes.shots?.length) {
      setShotList(shotRes.shots);
      setShotIndex(0);
    } else {
      const initial = [createShot(1)];
      setShotList(initial);
      await saveShots(initial);
    }
    persistReady.current = true;
  }

  async function bootstrap() {
    setBootstrapping(true);
    setError("");
    try {
      let me = await fetchMe();
      if (!me.user) {
        const entered = await enterDesk();
        me = { user: entered.user };
      }
      if (!me.user) {
        setUser(null);
        setError("无法创建工作台会话。若应用为 Private，请先用 Cursor 登录后再打开链接。");
        return;
      }
      setUser(me.user);

      try {
        await loadDeskData();
      } catch (err) {
        const code = (err as { code?: string })?.code;
        if (code === "UNAUTHORIZED") {
          try {
            const entered = await enterDesk();
            setUser(entered.user);
            await loadDeskData();
            return;
          } catch {
            // fall through to soft-fail desk
          }
        }
        // Soft-fail: still open the desk so users are not stuck on「不可用」.
        setError(err instanceof Error ? err.message : "工作台数据加载失败，可先绑定 API");
        setShowSetup(true);
        if (!shots.length) setShotList([createShot(1)]);
        persistReady.current = true;
      }
    } catch (err) {
      setUser(null);
      const message = err instanceof Error ? err.message : "工作台加载失败";
      setError(
        /sign_in|登录|UNAUTHORIZED|401/i.test(message)
          ? "需要先登录 Cursor（Private 应用），然后再进入工作台。"
          : message,
      );
    } finally {
      setBootstrapping(false);
    }
  }

  useEffect(() => {
    void bootstrap();
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!user || !persistReady.current) return;
    const timer = window.setTimeout(() => {
      void saveShots(shots).catch(() => undefined);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [shots, user]);

  const recordedCount = useMemo(
    () => shots.reduce((sum, s) => sum + Object.values(s.done || {}).filter(Boolean).length, 0),
    [shots],
  );

  function updateShot(patch: Partial<Shot>) {
    setShotList((prev) => prev.map((s, i) => (i === shotIndex ? { ...s, ...patch } : s)));
  }

  function markDone(id: ModuleId) {
    setShotList((prev) =>
      prev.map((s, i) => (i === shotIndex ? { ...s, done: { ...s.done, [id]: true } } : s)),
    );
  }

  async function refreshSetup() {
    const status = await fetchSetup();
    setSetup(status);
    return status;
  }

  async function handleSaveSetup(values: Record<string, unknown>) {
    await saveSetup(values);
    await refreshSetup();
    setShowSetup(false);
    setError("");
    setToast("模块 API 绑定已保存，已回到工作台");
    window.requestAnimationFrame(() => {
      document.getElementById("dashboard")?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  async function handleLogout() {
    await logout();
    persistReady.current = false;
    setUser(null);
    setSetup(DEFAULT_SETUP);
    setShotList([createShot(1)]);
    setShotIndex(0);
  }

  function ensureModuleReady(moduleId: ModuleId) {
    const mod = setup.capabilities?.modules?.[moduleId];
    if (!mod?.ready) {
      setShowSetup(true);
      setError(`请先为 ${moduleId.toUpperCase()} 绑定可用的网站 API`);
      return false;
    }
    return true;
  }

  async function runActiveModule() {
    if (!shot) return;
    setError("");
    if (!ensureModuleReady(active)) return;

    try {
      if (active === "analyze") {
        setBusy("ANALYZE 分析中…");
        const idea = draft.trim() || shot.idea;
        const { output } = await runAnalyze(idea, mediaNote(shot));
        updateShot({ idea, analyze: output });
        markDone("analyze");
        setToast("ANALYZE 完成，可在弹窗中直接编辑结果");
      } else if (active === "plan") {
        setBusy("PLAN 生成方案中…");
        const idea = draft.trim() || shot.idea;
        const { output } = await runPlan(idea, shot.analyze, mediaNote(shot));
        updateShot({ idea, plan: output });
        markDone("plan");
        setToast("PLAN 完成，可在弹窗中直接编辑方案");
      } else if (active === "assets") {
        setBusy("ASSETS 出图中…");
        const prompt =
          draft.trim() ||
          shot.assetPrompt ||
          `${shot.idea}，电影静帧，高细节，适合图生视频`;
        const { imageUrl } = await runAssets(
          prompt,
          aspectRatio,
          shot.uploadImage || undefined,
        );
        const history = [...(shot.assetHistory || []), imageUrl].slice(-8);
        updateShot({ assetPrompt: prompt, assetImage: imageUrl, assetHistory: history });
        markDone("assets");
        setToast("ASSETS 完成，可在画布切换历史 / 下载 / 送去 GENERATE");
      } else if (active === "prompt") {
        setBusy("PROMPT 优化中…");
        const idea = draft.trim() || shot.idea;
        const { output } = await runPrompt(idea, shot.analyze, shot.plan);
        const videoLine =
          output
            .split("\n")
            .find((l) => /VIDEO|视频/i.test(l))
            ?.replace(/^[^:：]*[:：]\s*/, "") || output;
        updateShot({ promptText: output, videoPrompt: videoLine });
        markDone("prompt");
        setToast("PROMPT 完成，可编辑后套用到 GENERATE");
      } else if (active === "generate") {
        setBusy("GENERATE 提交中…");
        const prompt = draft.trim() || shot.videoPrompt || shot.promptText || shot.idea;
        const genProvider = (setup.moduleBindings?.generate?.provider || "banana") as
          | "banana"
          | "jimeng"
          | "custom"
          | "local_motion";
        const created = await runGenerate({
          prompt,
          provider: genProvider,
          aspectRatio,
          duration,
          referenceImage: shot.uploadImage || shot.assetImage,
        });
        if (created.videoUrl || created.status === "completed") {
          updateShot({
            videoPrompt: prompt,
            taskId: created.taskId,
            videoUrl: created.videoUrl,
            progress: 100,
          });
          markDone("generate");
          setToast("GENERATE 完成，可在画布预览下载");
        } else {
          updateShot({ videoPrompt: prompt, taskId: created.taskId, progress: 5 });
          setBusy("GENERATE 渲染中…");
          let videoUrl = "";
          for (let i = 0; i < 90; i += 1) {
            const status = await pollGenerate(
              created.taskId,
              genProvider === "local_motion" ? "banana" : genProvider,
            );
            updateShot({ progress: status.progress || Math.min(95, 10 + i * 2) });
            if (["completed", "succeeded"].includes(status.status) && status.videoUrl) {
              videoUrl = status.videoUrl;
              break;
            }
            if (["failed", "cancelled"].includes(status.status)) {
              throw new Error(`生成失败：${status.status}`);
            }
            await sleep(4000);
          }
          if (!videoUrl) throw new Error("生成超时，请稍后重试");
          updateShot({ videoUrl, progress: 100 });
          markDone("generate");
          setToast("GENERATE 完成，可在画布预览下载");
        }
      }
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "SETUP_REQUIRED" || code === "JIMENG_SETUP_REQUIRED") setShowSetup(true);
      if (code === "UNAUTHORIZED") {
        setError("会话失效，正在重新进入…");
        void bootstrap();
        return;
      }
      setError(err instanceof Error ? err.message : "模块执行失败");
    } finally {
      setBusy("");
    }
  }

  if (bootstrapping) {
    return (
      <div className="auth-shell">
        <div className="ambient" aria-hidden="true">
          <span className="beam beam-tl" />
          <span className="beam beam-tr" />
        </div>
        <div className="auth-card reveal reveal-d1">
          <div className="auth-brand">MARKETEAM · PRODUCTION DESK</div>
          <h1 className="gradient-title">正在加载工作台…</h1>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-shell">
        <div className="ambient" aria-hidden="true">
          <span className="beam beam-tl" />
          <span className="beam beam-tr" />
        </div>
        <div className="auth-card reveal reveal-d1">
          <div className="auth-brand">MARKETEAM · PRODUCTION DESK</div>
          <h1 className="gradient-title">工作台暂时不可用</h1>
          <p className="auth-lead">{error || "请刷新页面重试"}</p>
          <div className="auth-actions" style={{ display: "flex", gap: 12, marginTop: 16 }}>
            <button className="btn btn-primary" type="button" onClick={() => void bootstrap()}>
              重试
            </button>
            {onBackHome ? (
              <button className="btn btn-ghost" type="button" onClick={onBackHome}>
                返回首页
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  const activeMeta = MODULES.find((m) => m.id === active)!;
  const caps = setup.capabilities || DEFAULT_SETUP.capabilities;

  function scrollToDashboard() {
    document.getElementById("dashboard")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <div className="desk">
      <div className="ambient" aria-hidden="true">
        <span className="beam beam-tl" />
        <span className="beam beam-tr" />
      </div>

      <header className="desk-float-nav reveal reveal-d1">
        <button className="nav-btn" type="button" onClick={() => onBackHome?.()}>
          Marketeam 首页
        </button>
        <span className="user-chip" title={user.email}>
          {user.name || user.email}
        </span>
        <button className="nav-btn active" type="button" onClick={scrollToDashboard}>
          操作台
        </button>
        <button className="nav-btn" type="button" onClick={() => setShowSetup(true)}>
          工具设置
        </button>
        <button className="nav-btn" type="button" onClick={() => setShowLogs(true)}>
          输出记录
        </button>
        <button
          className="nav-btn"
          type="button"
          onClick={() => {
            void handleLogout().then(() => onBackHome?.());
          }}
        >
          返回首页
        </button>
      </header>

      <section className="hero-center">
        <div className="hero-label reveal reveal-d1">MARKETEAM · PRODUCTION DESK</div>
        <h1 className="hero-title gradient-title reveal reveal-d2">IDEA BUILDER</h1>
        <p className="hero-copy reveal reveal-d3">
          用 Marketeam 连接顶尖营销人才与 AI 成片流水线：分析、方案、资产、提示词到视频生成，一站完成。
        </p>
        <div className="hero-actions reveal reveal-d4">
          <button className="btn btn-primary" type="button" onClick={scrollToDashboard}>
            打开工作台
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setShowSetup(true)}>
            绑定 API
          </button>
          <button className="btn btn-ghost" type="button" onClick={() => setShowLogs(true)}>
            输出记录
          </button>
        </div>
      </section>

      <section id="dashboard" className="dashboard-wrap reveal reveal-d5">
        <TiltMockup className="dashboard-tilt">
          <div className="dashboard-chrome">
            <div className="chrome-dots" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <div className="chrome-title">Marketeam · Production Desk</div>
            <div className="chrome-meta">
              {recordedCount}/{shots.length * MODULES.length} 已记录
            </div>
          </div>

          <div className="shot-bar">
            <label>
              当前镜头
              <select value={shotIndex} onChange={(e) => setShotIndex(Number(e.target.value))}>
                {shots.map((s, i) => (
                  <option key={s.id} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <button
              className="btn btn-ghost"
              type="button"
              onClick={() => {
                setShotList((prev) => [...prev, createShot(prev.length + 1)]);
                setShotIndex(shots.length);
                setToast("已新建镜头");
              }}
            >
              + 新建镜头
            </button>
            <span className="shot-count">
              {recordedCount}/{shots.length * MODULES.length} 模块已记录
            </span>
          </div>

          <GraphModuleRail
            modules={MODULES}
            active={active}
            done={shot?.done || {}}
            providerLabel={providerLabel}
            getProvider={(id) => caps.modules?.[id]?.provider || setup.moduleBindings?.[id]?.provider}
            isReady={(id) => Boolean(caps.modules?.[id]?.ready)}
            onSelect={(id) => {
              setActive(id);
              setError("");
              if (id === "analyze" || id === "plan" || id === "prompt") setDraft(shot.idea);
              if (id === "assets") setDraft(shot.assetPrompt || shot.idea);
              if (id === "generate") setDraft(shot.videoPrompt || shot.promptText || shot.idea);
            }}
          />

          <section className="work-area">
            <div className="work-main">
              <div className="work-head">
                <div>
                  <div className="eyebrow">MODULE / {activeMeta.en}</div>
                  <h2>
                    {activeMeta.en} {activeMeta.zh}
                  </h2>
                  <p>
                    {active === "analyze" && "可上传参考图/视频，运行后在弹窗中直接编辑分析结果。"}
                    {active === "plan" && "输入需求并上传素材，运行后在弹窗中可视化编辑方案。"}
                    {active === "assets" && "上传参考图后出图，弹窗中可切换历史、下载、送去 GENERATE。"}
                    {active === "prompt" && "生成提示词后可直接改字，再套用到下一步。"}
                    {active === "generate" && "用上传图或资产锚定生成，成片可在当前页预览下载。"}
                  </p>
                </div>
                {busy ? <span className="status-pill">{busy}</span> : null}
              </div>

              <div className="api-panel">
                <div className="api-title">
                  当前模块 API：
                  {providerLabel(caps.modules?.[active]?.provider || setup.moduleBindings?.[active]?.provider)}
                </div>
                <div className="api-rows">
                  <span className={caps.modules?.[active]?.ready ? "on" : "off"}>
                    {active.toUpperCase()}：{caps.modules?.[active]?.ready ? "已就绪" : "未配置"}
                  </span>
                  <span className="on">
                    模型：{caps.modules?.[active]?.model || setup.moduleBindings?.[active]?.model || "默认"}
                  </span>
                </div>
                <button className="btn btn-ghost api-bind-btn" type="button" onClick={() => setShowSetup(true)}>
                  按模块绑定 API
                </button>
              </div>

              {error ? <p className="error">{error}</p> : null}

              <ModuleWorkspace
                moduleId={active}
                shot={shot}
                draft={draft}
                busy={!!busy}
                aspectRatio={aspectRatio}
                duration={duration}
                onDraftChange={setDraft}
                onAspectChange={setAspectRatio}
                onDurationChange={setDuration}
                onUploadImage={(dataUrl) => {
                  updateShot({ uploadImage: dataUrl });
                  setToast("图片已上传到当前模块");
                }}
                onUploadVideo={(dataUrl) => {
                  updateShot({ uploadVideo: dataUrl });
                  setToast("视频已上传到当前模块");
                }}
                onClearUpload={(kind) => {
                  updateShot(kind === "image" ? { uploadImage: undefined } : { uploadVideo: undefined });
                }}
                onTextOutputChange={(moduleId, value) => {
                  if (moduleId === "analyze") updateShot({ analyze: value });
                  if (moduleId === "plan") updateShot({ plan: value });
                  if (moduleId === "prompt") {
                    const videoLine =
                      value
                        .split("\n")
                        .find((l) => /VIDEO|视频/i.test(l))
                        ?.replace(/^[^:：]*[:：]\s*/, "") || value;
                    updateShot({ promptText: value, videoPrompt: videoLine });
                  }
                }}
                onSelectHistoryImage={(url) => updateShot({ assetImage: url })}
                onRun={() => void runActiveModule()}
                onApplyTextToDraft={() => {
                  const text =
                    active === "analyze"
                      ? shot.analyze
                      : active === "plan"
                        ? shot.plan
                        : shot.promptText;
                  if (!text) return;
                  setDraft(text);
                  setToast("已把结果套用到输入框，可继续改后重跑");
                }}
                onUseAssetForGenerate={() => {
                  if (!shot.assetImage) return;
                  setActive("generate");
                  setDraft(shot.videoPrompt || shot.promptText || shot.idea);
                  setToast("已跳到 GENERATE，并将当前资产作为参考");
                }}
                onDownload={(kind) => {
                  if (kind === "text") {
                    const text =
                      active === "analyze"
                        ? shot.analyze
                        : active === "plan"
                          ? shot.plan
                          : shot.promptText;
                    if (!text) return;
                    downloadText(text, `${active}-${shot.name}.txt`);
                    return;
                  }
                  if (kind === "image" && shot.assetImage) {
                    downloadDataUrl(shot.assetImage, `${shot.name}-asset.jpg`);
                    return;
                  }
                  if (kind === "video" && shot.videoUrl) {
                    downloadDataUrl(shot.videoUrl, `${shot.name}.mp4`);
                  }
                }}
                onGoPrev={() => {
                  const idx = MODULES.findIndex((m) => m.id === active);
                  if (idx > 0) setActive(MODULES[idx - 1].id);
                }}
                canGoPrev={active !== "analyze"}
              />
            </div>

            <aside className="work-side">
              <div className="side-card">
                <div className="eyebrow">工具入口</div>
                <button type="button" className="side-link" onClick={() => setShowSetup(true)}>
                  对话配置入口
                </button>
                <button type="button" className="side-link" onClick={() => setShowSetup(true)}>
                  工具配置入口
                </button>
                <p className="side-note">
                  本机访客会话的密钥与镜头数据相互隔离。模块输出会自动承接：分析 → 方案 → 资产 → 提示词 →
                  生成。
                </p>
                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => {
                    const blob = [shot.analyze, shot.plan, shot.promptText, shot.videoPrompt]
                      .filter(Boolean)
                      .join("\n\n---\n\n");
                    void navigator.clipboard.writeText(blob || "暂无内容");
                    setToast("已复制当前镜头可交接内容");
                  }}
                >
                  预览并复制交接内容
                </button>
                <button type="button" className="side-link" onClick={() => setShowLogs(true)}>
                  查看当前及其他镜头输出
                </button>
              </div>
            </aside>
          </section>
        </TiltMockup>
      </section>

      {showLogs ? (
        <div className="modal-backdrop" onClick={() => setShowLogs(false)}>
          <div className="modal logs-modal" onClick={(e) => e.stopPropagation()}>
            <h2>输出记录</h2>
            <p>仅显示你账号下的镜头结果。</p>
            <div className="logs-list">
              {shots.map((s) => (
                <div key={s.id} className="log-item">
                  <strong>{s.name}</strong>
                  <div>ANALYZE：{s.done?.analyze ? "完成" : "未完成"}</div>
                  <div>PLAN：{s.done?.plan ? "完成" : "未完成"}</div>
                  <div>ASSETS：{s.done?.assets ? "完成" : "未完成"}</div>
                  <div>PROMPT：{s.done?.prompt ? "完成" : "未完成"}</div>
                  <div>GENERATE：{s.done?.generate ? "完成" : "未完成"}</div>
                </div>
              ))}
            </div>
            <div className="actions">
              <button className="btn btn-ghost" type="button" onClick={() => setShowLogs(false)}>
                关闭
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showSetup ? (
        <SetupModal initial={setup} onClose={() => setShowSetup(false)} onSave={handleSaveSetup} />
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}

function sleep(ms: number) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}
