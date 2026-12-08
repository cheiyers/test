import { FormEvent, useState } from "react";
import { enterWithCursor, login, register } from "./api";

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
  const [hint, setHint] = useState(
    "忘记密码：需用与该邮箱绑定的 Cursor 账号打开应用后，再在注册页提交以重置",
  );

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
      if (mode === "login") {
        await login(email.trim(), password);
      } else {
        const result = await register(email.trim(), password, name || undefined);
        if (result.reclaimed) {
          setHint("已通过 Cursor 身份重置该邮箱密码并登录");
        }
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
          {mode === "login" ? "登录后开始创作" : "注册 / 重置密码"}
        </h1>
        <p className="hero-copy reveal reveal-d3">
          使用邮箱进入工作台。仅当 Cursor 账号邮箱与注册邮箱一致（或已绑定）时，才能在注册页重置密码。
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
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="例如 Pass1234"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
            />
            <p className="field-hint">至少 8 位，需同时包含字母和数字</p>
          </div>
          {error ? <p className="error">{error}</p> : null}
          {hint ? <p className="field-hint">{hint}</p> : null}
          <button className="btn btn-primary" type="submit" disabled={busy}>
            {busy ? "处理中…" : mode === "login" ? "登录并进入工作台" : "注册 / 重置并进入"}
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
          {mode === "login" ? "没有账号或忘记密码？去注册/重置" : "已有账号？去登录"}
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
