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
  const [chatModel, setChatModel] = useState(initial.chatModel || "gpt-4o-mini");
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
        chatModel,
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
      <div className="modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h2>连接 API 令牌</h2>
        <p>配置一次即可。147AI 负责对话 / 出图 / Seedance 视频；即梦 AK/SK 可选，用于 GENERATE 切换官方通道。</p>
        <form className="field-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="bananaBaseUrl">147AI Base URL</label>
            <input id="bananaBaseUrl" value={bananaBaseUrl} onChange={(e) => setBananaBaseUrl(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="bananaApiKey">
              147AI API Key {initial.bananaApiKey ? `（当前 ${initial.bananaApiKey}）` : ""}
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
          <div className="row-3">
            <div className="field">
              <label htmlFor="chatModel">对话模型</label>
              <input id="chatModel" value={chatModel} onChange={(e) => setChatModel(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="imageModel">出图模型</label>
              <input id="imageModel" value={imageModel} onChange={(e) => setImageModel(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="videoModel">视频模型</label>
              <input id="videoModel" value={videoModel} onChange={(e) => setVideoModel(e.target.value)} />
            </div>
          </div>
          <div className="field">
            <label htmlFor="jimengAccessKey">即梦 Access Key（可选）</label>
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
            <label htmlFor="jimengSecretKey">即梦 Secret Key（可选）</label>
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
              {saving ? "保存中…" : "保存并连接"}
            </button>
            <button className="btn btn-ghost" type="button" onClick={onClose}>
              取消
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
