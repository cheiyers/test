import { FormEvent, useState } from "react";
import { enterWithCursor } from "./api";

type Mode = "login" | "register";

type Props = {
  onSuccess: () => void;
  onBackHome?: () => void;
};

export function AuthScreen({ onSuccess, onBackHome }: Props) {
  const [mode, setMode] = useState<Mode>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleCursorEnter() {
    setBusy(true);
    setError("");
    try {
      await enterWithCursor();
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cursor 身份登录失败");
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
      const body =
        mode === "login" ? { email, password } : { email, password, name: name || undefined };
      const response = await fetch(endpoint, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const contentType = response.headers.get("content-type") || "";
      const json = contentType.includes("application/json")
        ? await response.json().catch(() => ({}))
        : {};
      if (!response.ok) {
        throw new Error(
          (json as { error?: string }).error ||
            `认证失败（${response.status}），请改用 Cursor 身份进入或重新注册`,
        );
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : "认证失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="auth-shell">
      <div className="ambient" aria-hidden="true">
        <span className="beam beam-tl" />
        <span className="beam beam-tr" />
      </div>
      <div className="auth-hero">
        <div className="hero-label reveal reveal-d1">MARKETEAM · AI VIDEO DESK</div>
        <h1 className="hero-title gradient-title reveal reveal-d2">进入你的工作台</h1>
        <p className="hero-copy reveal reveal-d3">
          私有应用已通过 Cursor 登录鉴权。优先使用 Cursor 身份进入；邮箱账号仅作备用。
        </p>
      </div>
      <div className="auth-card reveal reveal-d4">
        <button className="btn btn-primary" type="button" disabled={busy} onClick={() => void handleCursorEnter()}>
          {busy ? "处理中…" : "使用 Cursor 身份进入工作台"}
        </button>
        <p className="auth-or">或使用邮箱{mode === "login" ? "登录" : "注册"}</p>
        <form className="field-grid" onSubmit={handleSubmit}>
          {mode === "register" ? (
            <div className="field">
              <label htmlFor="name">昵称（可选）</label>
              <input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="创作者" />
            </div>
          ) : null}
          <div className="field">
            <label htmlFor="email">邮箱</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
            />
          </div>
          <div className="field">
            <label htmlFor="password">密码</label>
            <input
              id="password"
              type="password"
              required
              minLength={10}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="例如 Pass123456"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
            <p className="field-hint">密码至少 10 位，且必须同时包含字母和数字</p>
          </div>
          {error ? <p className="error">{error}</p> : null}
          <button className="btn btn-ghost" type="submit" disabled={busy}>
            {busy ? "处理中…" : mode === "login" ? "邮箱登录" : "邮箱注册"}
          </button>
        </form>
        <button
          className="auth-switch"
          type="button"
          onClick={() => {
            setMode(mode === "login" ? "register" : "login");
            setError("");
          }}
        >
          {mode === "login" ? "没有邮箱账号？去注册" : "已有邮箱账号？去登录"}
        </button>
        {onBackHome ? (
          <button className="auth-switch" type="button" onClick={onBackHome} style={{ display: "block", marginTop: 12 }}>
            返回 Marketeam 首页
          </button>
        ) : null}
      </div>
    </div>
  );
}
