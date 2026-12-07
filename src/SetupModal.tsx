import { FormEvent, useState } from "react";
import type { SetupStatus } from "./api";

type Props = {
  initial: SetupStatus;
  onClose: () => void;
  onSave: (values: Record<string, string>) => Promise<void>;
};

export function SetupModal({ initial, onClose, onSave }: Props) {
  const [bananaBaseUrl, setBananaBaseUrl] = useState(initial.bananaBaseUrl || "https://api.147ai.cn");
  const [bananaApiKey, setBananaApiKey] = useState("");
  const [jimengAccessKey, setJimengAccessKey] = useState("");
  const [jimengSecretKey, setJimengSecretKey] = useState("");
  const [imageModel, setImageModel] = useState(initial.imageModel);
  const [videoModel, setVideoModel] = useState(initial.videoModel);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await onSave({
        bananaBaseUrl,
        bananaApiKey: bananaApiKey || initial.bananaApiKey,
        jimengAccessKey: jimengAccessKey || initial.jimengAccessKey,
        jimengSecretKey: jimengSecretKey || initial.jimengSecretKey,
        imageModel,
        videoModel,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="setup-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="setup-title">首次配置</h2>
        <p>
          只需配置一次。147AI Key 用于出图与 Seedance 出视频；即梦 AK/SK 预留给后期切换官方视频通道。
        </p>
        <form className="field-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="bananaBaseUrl">147AI Base URL</label>
            <input
              id="bananaBaseUrl"
              value={bananaBaseUrl}
              onChange={(e) => setBananaBaseUrl(e.target.value)}
              placeholder="https://api.147ai.cn"
            />
          </div>
          <div className="field">
            <label htmlFor="bananaApiKey">
              147AI / Banana API Key {initial.bananaApiKey ? `（当前 ${initial.bananaApiKey}）` : ""}
            </label>
            <input
              id="bananaApiKey"
              type="password"
              value={bananaApiKey}
              onChange={(e) => setBananaApiKey(e.target.value)}
              placeholder="sk-..."
              autoComplete="off"
            />
          </div>
          <div className="row-2">
            <div className="field">
              <label htmlFor="imageModel">出图模型</label>
              <input
                id="imageModel"
                value={imageModel}
                onChange={(e) => setImageModel(e.target.value)}
              />
            </div>
            <div className="field">
              <label htmlFor="videoModel">视频模型</label>
              <input
                id="videoModel"
                value={videoModel}
                onChange={(e) => setVideoModel(e.target.value)}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="jimengAccessKey">
              即梦 / 火山 Access Key {initial.jimengAccessKey ? `（当前 ${initial.jimengAccessKey}）` : "（可选预留）"}
            </label>
            <input
              id="jimengAccessKey"
              type="password"
              value={jimengAccessKey}
              onChange={(e) => setJimengAccessKey(e.target.value)}
              placeholder="AKLT..."
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor="jimengSecretKey">即梦 / 火山 Secret Key（可选预留）</label>
            <input
              id="jimengSecretKey"
              type="password"
              value={jimengSecretKey}
              onChange={(e) => setJimengSecretKey(e.target.value)}
              placeholder="******"
              autoComplete="off"
            />
          </div>
          {error ? <p className="error">{error}</p> : null}
          <div className="actions">
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? "保存中…" : "保存并开始用"}
            </button>
            <button className="btn btn-ghost" type="button" onClick={onClose}>
              稍后
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
