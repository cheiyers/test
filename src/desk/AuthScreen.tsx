import { FormEvent, useState } from "react";
import { enterWithCursor } from "./api";

type Mode = "login" | "register";

type Props = {
  onSuccess: () => void;
  onBackHome?: () => void;
};

export function AuthScreen({ onSuccess, onBackHome }: Props) {
  const [mode, setMode] = useState<Mode>("register");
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
      setError(
        err instanceof Error
          ? err.message
          : "当前访客没有 Cursor 身份，请改用邮箱注册/登录",
      );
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
          (json as { error?: string }).error || `认证失败（${response.status}），请检查邮箱与密码`,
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
        <h1 className="hero-title gradient-title reveal reveal-d2">
          {mode === "login" ? "登录后开始创作" : "注册你的工作台"}
        </h1>
        <p className="hero-copy reveal reveal-d3">
          其他人打开链接后可用邮箱注册进入；每人独立密钥与镜头。已用 Cursor 打开时也可一键进入。
        </p>
      </div>
      <div className="auth-card reveal reveal-d4">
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
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "处理中…" : mode === "login" ? "登录并进入工作台" : "注册并进入"}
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
          {mode === "login" ? "没有账号？去注册" : "已有账号？去登录"}
        </button>
        <p className="auth-or">可选</p>
        <button className="btn btn-ghost" type="button" disabled={busy} onClick={() => void handleCursorEnter()}>
          使用 Cursor 身份进入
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
