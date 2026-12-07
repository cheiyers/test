import { ChangeEvent, useRef } from "react";

export type ModuleId = "analyze" | "plan" | "assets" | "prompt" | "generate";

export type ShotMedia = {
  uploadImage?: string;
  uploadVideo?: string;
  analyze: string;
  plan: string;
  assetImage?: string;
  assetHistory?: string[];
  promptText: string;
  videoUrl?: string;
  progress?: number;
  taskId?: string;
};

type Props = {
  moduleId: ModuleId;
  shot: ShotMedia;
  draft: string;
  busy: boolean;
  aspectRatio: string;
  duration: number;
  onDraftChange: (value: string) => void;
  onAspectChange: (value: string) => void;
  onDurationChange: (value: number) => void;
  onUploadImage: (dataUrl: string) => void;
  onUploadVideo: (dataUrl: string) => void;
  onClearUpload: (kind: "image" | "video") => void;
  onTextOutputChange: (moduleId: "analyze" | "plan" | "prompt", value: string) => void;
  onSelectHistoryImage: (url: string) => void;
  onRun: () => void;
  onApplyTextToDraft: () => void;
  onUseAssetForGenerate: () => void;
  onDownload: (kind: "image" | "video" | "text") => void;
  onGoPrev: () => void;
  canGoPrev: boolean;
};

export function ModuleWorkspace(props: Props) {
  const imageInput = useRef<HTMLInputElement>(null);
  const videoInput = useRef<HTMLInputElement>(null);

  async function readFile(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    const b64 = btoa(binary);
    return `data:${file.type || "application/octet-stream"};base64,${b64}`;
  }

  async function onPickImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 12 * 1024 * 1024) {
      alert("图片请小于 12MB");
      return;
    }
    props.onUploadImage(await readFile(file));
  }

  async function onPickVideo(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 40 * 1024 * 1024) {
      alert("视频请小于 40MB");
      return;
    }
    props.onUploadVideo(await readFile(file));
  }

  const textValue =
    props.moduleId === "analyze"
      ? props.shot.analyze
      : props.moduleId === "plan"
        ? props.shot.plan
        : props.moduleId === "prompt"
          ? props.shot.promptText
          : "";

  return (
    <div className="workspace">
      <div className="workspace-input">
        <div className="upload-row">
          <div className="upload-card">
            <div className="eyebrow">上传图片</div>
            <p>可作参考图 / 图生图 / 图生视频锚定</p>
            <div className="actions" style={{ marginTop: "0.55rem" }}>
              <button className="btn btn-ghost" type="button" onClick={() => imageInput.current?.click()}>
                选择图片
              </button>
              {props.shot.uploadImage ? (
                <button className="btn btn-ghost" type="button" onClick={() => props.onClearUpload("image")}>
                  清除
                </button>
              ) : null}
            </div>
            <input ref={imageInput} type="file" accept="image/*" hidden onChange={(e) => void onPickImage(e)} />
            {props.shot.uploadImage ? (
              <img className="upload-thumb" src={props.shot.uploadImage} alt="上传图片" />
            ) : (
              <div className="upload-empty">未上传</div>
            )}
          </div>

          <div className="upload-card">
            <div className="eyebrow">上传视频</div>
            <p>可作参考素材预览；生成时优先使用图片锚定</p>
            <div className="actions" style={{ marginTop: "0.55rem" }}>
              <button className="btn btn-ghost" type="button" onClick={() => videoInput.current?.click()}>
                选择视频
              </button>
              {props.shot.uploadVideo ? (
                <button className="btn btn-ghost" type="button" onClick={() => props.onClearUpload("video")}>
                  清除
                </button>
              ) : null}
            </div>
            <input ref={videoInput} type="file" accept="video/*" hidden onChange={(e) => void onPickVideo(e)} />
            {props.shot.uploadVideo ? (
              <video className="upload-thumb" src={props.shot.uploadVideo} controls playsInline />
            ) : (
              <div className="upload-empty">未上传</div>
            )}
          </div>
        </div>

        {(props.moduleId === "assets" || props.moduleId === "generate") && (
          <div className="row-2">
            <div className="field">
              <label>画幅</label>
              <select value={props.aspectRatio} onChange={(e) => props.onAspectChange(e.target.value)}>
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
              </select>
            </div>
            {props.moduleId === "generate" ? (
              <div className="field">
                <label>时长</label>
                <select
                  value={props.duration}
                  onChange={(e) => props.onDurationChange(Number(e.target.value))}
                >
                  {[4, 5, 6, 8, 10].map((n) => (
                    <option key={n} value={n}>
                      {n}s
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div />
            )}
          </div>
        )}

        <div className="field">
          <label>请求 / 提示词</label>
          <textarea
            value={props.draft}
            onChange={(e) => props.onDraftChange(e.target.value)}
            rows={5}
            placeholder="输入你的创作要求；可配合上方上传素材一起运行"
          />
        </div>

        <div className="actions">
          <button className="btn btn-primary" type="button" disabled={props.busy} onClick={props.onRun}>
            {props.busy ? "运行中…" : `运行并可视化`}
          </button>
          {props.canGoPrev ? (
            <button className="btn btn-ghost" type="button" onClick={props.onGoPrev}>
              上一步
            </button>
          ) : null}
        </div>
      </div>

      <div className="workspace-stage">
        <div className="stage-toolbar">
          <div className="eyebrow">可视化结果 / 直接操作</div>
          <div className="actions" style={{ marginTop: 0 }}>
            {(props.moduleId === "analyze" || props.moduleId === "plan" || props.moduleId === "prompt") && textValue ? (
              <>
                <button className="btn btn-ghost" type="button" onClick={props.onApplyTextToDraft}>
                  套用到输入框
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => props.onDownload("text")}>
                  下载文本
                </button>
              </>
            ) : null}
            {props.moduleId === "assets" && props.shot.assetImage ? (
              <>
                <button className="btn btn-ghost" type="button" onClick={props.onUseAssetForGenerate}>
                  用于 GENERATE
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => props.onDownload("image")}>
                  下载图片
                </button>
              </>
            ) : null}
            {props.moduleId === "generate" && props.shot.videoUrl ? (
              <button className="btn btn-ghost" type="button" onClick={() => props.onDownload("video")}>
                下载视频
              </button>
            ) : null}
            <button className="btn btn-primary" type="button" disabled={props.busy} onClick={props.onRun}>
              重新生成
            </button>
          </div>
        </div>

        <div className="stage-canvas">
          {(props.moduleId === "analyze" || props.moduleId === "plan" || props.moduleId === "prompt") && (
            <textarea
              className="stage-editor"
              value={textValue}
              onChange={(e) =>
                props.onTextOutputChange(props.moduleId as "analyze" | "plan" | "prompt", e.target.value)
              }
              placeholder="运行后可在此直接编辑结果，并套用到下一步"
            />
          )}

          {props.moduleId === "assets" && (
            <div className="stage-media">
              {props.shot.assetImage ? (
                <img src={props.shot.assetImage} alt="生成资产" />
              ) : props.shot.uploadImage ? (
                <img src={props.shot.uploadImage} alt="上传参考" />
              ) : (
                <div className="stage-empty">运行 ASSETS 后，这里显示可操作的图片画布</div>
              )}
              {props.shot.assetHistory && props.shot.assetHistory.length > 1 ? (
                <div className="history-strip">
                  {props.shot.assetHistory.map((url, idx) => (
                    <button
                      key={`${idx}-${url.slice(0, 24)}`}
                      type="button"
                      className={`history-thumb ${url === props.shot.assetImage ? "active" : ""}`}
                      onClick={() => props.onSelectHistoryImage(url)}
                    >
                      <img src={url} alt={`历史 ${idx + 1}`} />
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {props.moduleId === "generate" && (
            <div className="stage-media">
              {props.shot.videoUrl ? (
                <video src={props.shot.videoUrl} controls playsInline autoPlay loop />
              ) : props.shot.uploadVideo ? (
                <video src={props.shot.uploadVideo} controls playsInline />
              ) : props.shot.assetImage || props.shot.uploadImage ? (
                <img src={props.shot.assetImage || props.shot.uploadImage} alt="待生成参考" />
              ) : (
                <div className="stage-empty">运行 GENERATE 后，这里可直接预览并下载成片</div>
              )}
              {typeof props.shot.progress === "number" && !props.shot.videoUrl ? (
                <div className="progress">
                  <span style={{ width: `${Math.max(4, props.shot.progress)}%` }} />
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
