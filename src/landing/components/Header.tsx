const NAV = [
  { label: "流水线", href: "#" },
  { label: "模块能力", href: "#" },
  { label: "API 绑定", href: "#" },
  { label: "成片预览", href: "#" },
];

const LOGO =
  "https://polo-pecan-73837341.figma.site/_assets/v11/17ae538989a509947a8de3892c644664895e69b1.png";

type Props = {
  onLogin?: () => void;
  onJoin?: () => void;
};

export function Header({ onLogin, onJoin }: Props) {
  return (
    <header className="site-header anim-fade-down">
      <div className="header-inner">
        <div className="header-left">
          <a className="logo-link" href="#" aria-label="Marketeam" onClick={(e) => e.preventDefault()}>
            <img src={LOGO} alt="Marketeam" height={32} />
          </a>
          <nav className="nav-links" aria-label="Primary">
            {NAV.map((item) => (
              <a key={item.label} href={item.href} className="nav-link" onClick={(e) => e.preventDefault()}>
                {item.label}
              </a>
            ))}
          </nav>
        </div>
        <div className="header-right">
          <button type="button" className="login-link" onClick={onLogin}>
            登录
          </button>
          <div className="btn-border-wrap">
            <button className="pill-btn join-btn" type="button" onClick={onJoin}>
              <span>开始创作</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
