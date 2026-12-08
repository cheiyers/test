import { FormEvent, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type { ModuleBindings, ProviderName, SetupStatus } from "./api";

type Props = {
  initial: SetupStatus;
  onClose: () => void;
  onSave: (values: Record<string, unknown>) => Promise<void>;
};

const MODULES: Array<{ id: keyof ModuleBindings; label: string; allow: ProviderName[] }> = [
  { id: "analyze", label: "ANALYZE 画面分析", allow: ["banana", "custom", "pollinations"] },
  { id: "plan", label: "PLAN 沟通方案", allow: ["banana", "custom", "pollinations"] },
  { id: "assets", label: "ASSETS 参考出图", allow: ["banana", "custom", "pollinations"] },
  { id: "prompt", label: "PROMPT 提示词", allow: ["banana", "custom", "pollinations"] },
  {
    id: "generate",
    label: "GENERATE 视频生成",
    allow: ["banana", "jimeng", "custom", "local_motion"],
  },
];

export function SetupModal({ initial, onClose, onSave }: Props) {
  const [bananaBaseUrl, setBananaBaseUrl] = useState(
    initial.providers?.banana?.baseUrl || initial.bananaBaseUrl || "https://api.147ai.cn",
  );
  const [bananaApiKey, setBananaApiKey] = useState("");
  const [bananaChat, setBananaChat] = useState(
    initial.providers?.banana?.chatModel || initial.chatModel || "gpt-4o-mini",
  );
  const [bananaImage, setBananaImage] = useState(
    initial.providers?.banana?.imageModel || initial.imageModel,
  );
  const [bananaVideo, setBananaVideo] = useState(
    initial.providers?.banana?.videoModel || initial.videoModel,
  );

  const [jimengAccessKey, setJimengAccessKey] = useState("");
  const [jimengSecretKey, setJimengSecretKey] = useState("");

  const [customBaseUrl, setCustomBaseUrl] = useState(
    initial.providers?.custom?.baseUrl || "https://api.openai.com",
  );
  const [customApiKey, setCustomApiKey] = useState("");
  const [customChat, setCustomChat] = useState(initial.providers?.custom?.chatModel || "gpt-4o-mini");
  const [customImage, setCustomImage] = useState(initial.providers?.custom?.imageModel || "gpt-image-1");
  const [customVideo, setCustomVideo] = useState(initial.providers?.custom?.videoModel || "sora");

  const [bindings, setBindings] = useState<ModuleBindings>(
    initial.moduleBindings || {
      analyze: { provider: "banana", model: "" },
      plan: { provider: "banana", model: "" },
      assets: { provider: "banana", model: "" },
      prompt: { provider: "banana", model: "" },
      generate: { provider: "banana", model: "" },
    },
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("setup-open");
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      document.body.classList.remove("setup-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const summary = useMemo(
    () =>
      MODULES.map((m) => {
        const b = bindings[m.id];
        const name =
          b.provider === "banana"
            ? "147AI"
            : b.provider === "jimeng"
              ? "即梦"
              : b.provider === "pollinations"
                ? "Pollinations"
                : b.provider === "local_motion"
                  ? "本地动效"
                  : "自定义";
        return `${m.id.toUpperCase()}→${name}`;
      }).join(" · "),
    [bindings],
  );

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        providers: {
          banana: {
            baseUrl: bananaBaseUrl,
            apiKey: bananaApiKey || initial.providers?.banana?.apiKey || initial.bananaApiKey,
            chatModel: bananaChat,
            imageModel: bananaImage,
            videoModel: bananaVideo,
          },
          jimeng: {
            accessKey: jimengAccessKey || initial.providers?.jimeng?.accessKey || initial.jimengAccessKey,
            secretKey: jimengSecretKey || initial.providers?.jimeng?.secretKey || initial.jimengSecretKey,
          },
          custom: {
            baseUrl: customBaseUrl,
            apiKey: customApiKey || initial.providers?.custom?.apiKey || "",
            chatModel: customChat,
            imageModel: customImage,
            videoModel: customVideo,
          },
        },
        moduleBindings: bindings,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
      setSaving(false);
    }
  }

  return createPortal(
    <div className="setup-overlay" role="presentation" onClick={onClose}>
      <div
        className="setup-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="setup-panel-head">
          <div>
            <h2 id="setup-title">按模块绑定 API</h2>
            <p>配置凭证并选择各模块来源，保存后自动回到工作台。</p>
          </div>
          <button className="btn btn-ghost setup-close" type="button" onClick={onClose}>
            关闭
          </button>
        </header>

        <p className="setup-summary">当前绑定：{summary}</p>

        <form className="setup-form" onSubmit={handleSubmit}>
          <div className="setup-scroll">
            <div className="setup-section">
              <h3>网站凭证 · 147AI / Banana</h3>
              <div className="field">
                <label>Base URL（仅允许白名单 https 域名）</label>
                <input
                  value={bananaBaseUrl}
                  onChange={(e) => setBananaBaseUrl(e.target.value)}
                  placeholder="https://api.147ai.cn"
                />
              </div>
              <div className="field">
                <label>
                  API Key{" "}
                  {initial.providers?.banana?.apiKey || initial.bananaApiKey
                    ? `（当前 ${initial.providers?.banana?.apiKey || initial.bananaApiKey}）`
                    : ""}
                </label>
                <input
                  type="password"
                  value={bananaApiKey}
                  onChange={(e) => setBananaApiKey(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                />
              </div>
              <div className="row-3">
                <div className="field">
                  <label>对话模型</label>
                  <input value={bananaChat} onChange={(e) => setBananaChat(e.target.value)} />
                </div>
                <div className="field">
                  <label>出图模型</label>
                  <input value={bananaImage} onChange={(e) => setBananaImage(e.target.value)} />
                </div>
                <div className="field">
                  <label>视频模型</label>
                  <input value={bananaVideo} onChange={(e) => setBananaVideo(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="setup-section">
              <h3>网站凭证 · 即梦 / 火山</h3>
              <div className="row-2">
                <div className="field">
                  <label>Access Key</label>
                  <input
                    type="password"
                    value={jimengAccessKey}
                    onChange={(e) => setJimengAccessKey(e.target.value)}
                    placeholder="AKLT..."
                    autoComplete="off"
                  />
                </div>
                <div className="field">
                  <label>Secret Key</label>
                  <input
                    type="password"
                    value={jimengSecretKey}
                    onChange={(e) => setJimengSecretKey(e.target.value)}
                    placeholder="******"
                    autoComplete="off"
                  />
                </div>
              </div>
            </div>

            <div className="setup-section">
              <h3>网站凭证 · 自定义 OpenAI 兼容</h3>
              <div className="field">
                <label>Base URL（OpenAI / OpenRouter / DeepSeek / Groq 等）</label>
                <input
                  value={customBaseUrl}
                  onChange={(e) => setCustomBaseUrl(e.target.value)}
                  placeholder="https://api.openai.com"
                />
              </div>
              <div className="field">
                <label>API Key</label>
                <input
                  type="password"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder="sk-..."
                  autoComplete="off"
                />
              </div>
              <div className="row-3">
                <div className="field">
                  <label>对话模型</label>
                  <input value={customChat} onChange={(e) => setCustomChat(e.target.value)} />
                </div>
                <div className="field">
                  <label>出图模型</label>
                  <input value={customImage} onChange={(e) => setCustomImage(e.target.value)} />
                </div>
                <div className="field">
                  <label>视频模型</label>
                  <input value={customVideo} onChange={(e) => setCustomVideo(e.target.value)} />
                </div>
              </div>
            </div>

            <div className="setup-section">
              <h3>模块绑定</h3>
              <div className="binding-list">
                {MODULES.map((mod) => (
                  <div key={mod.id} className="binding-row">
                    <div className="binding-label">{mod.label}</div>
                    <select
                      value={bindings[mod.id].provider}
                      onChange={(e) =>
                        setBindings((prev) => ({
                          ...prev,
                          [mod.id]: { ...prev[mod.id], provider: e.target.value as ProviderName },
                        }))
                      }
                    >
                      {mod.allow.includes("banana") ? <option value="banana">147AI / Banana</option> : null}
                      {mod.allow.includes("jimeng") ? <option value="jimeng">即梦 / 火山</option> : null}
                      {mod.allow.includes("custom") ? (
                        <option value="custom">自定义 OpenAI 兼容</option>
                      ) : null}
                      {mod.allow.includes("pollinations") ? (
                        <option value="pollinations">Pollinations 免费</option>
                      ) : null}
                      {mod.allow.includes("local_motion") ? (
                        <option value="local_motion">本地静帧动效</option>
                      ) : null}
                    </select>
                    <input
                      value={bindings[mod.id].model}
                      onChange={(e) =>
                        setBindings((prev) => ({
                          ...prev,
                          [mod.id]: { ...prev[mod.id], model: e.target.value },
                        }))
                      }
                      placeholder="模型覆盖（可空）"
                    />
                  </div>
                ))}
              </div>
            </div>

            {error ? <p className="error">{error}</p> : null}
          </div>

          <footer className="setup-panel-foot">
            <button className="btn btn-ghost" type="button" onClick={onClose} disabled={saving}>
              取消
            </button>
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? "保存中…" : "保存并回到工作台"}
            </button>
          </footer>
        </form>
      </div>
    </div>,
    document.body,
  );
}
