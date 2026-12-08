import { GraphModulesVisualization } from "./components/GraphModulesVisualization";
import { Header } from "./components/Header";
import { LogoTicker } from "./components/LogoTicker";
import { TypewriterHeading } from "./components/TypewriterHeading";

const HEADING = "AI 视频创作台 —— 分析到成片，一条流水线搞定";
const DARK_CHARS = "AI 视频创作台 —— ".length;

const FEATURES = [
  "多用户登录，密钥与镜头按账号隔离",
  "ANALYZE → PLAN → ASSETS → PROMPT → GENERATE",
  "按模块绑定不同网站 API，运行后弹窗预览编辑",
];

type Props = {
  onEnter: () => void;
};

export function LandingPage({ onEnter }: Props) {
  return (
    <div className="app landing-app">
      <Header onLogin={onEnter} onJoin={onEnter} />

      <main className="hero">
        <section className="hero-left anim-fade-up">
          <TypewriterHeading text={HEADING} darkChars={DARK_CHARS} />
          <p className="hero-bridge">
            Marketeam IDEA BUILDER：上传素材、跑通模块，结果以弹窗编辑，直接生成可下载成片。
          </p>
          <ul className="hero-features">
            {FEATURES.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>

          <div className="cta-block">
            <div className="btn-border-wrap cta-wrap">
              <button className="pill-btn start-btn" type="button" onClick={onEnter}>
                <span>进入工作台</span>
                <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
                  <path
                    d="M6.75 4.5L11.25 9L6.75 13.5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </div>
          </div>
        </section>

        <section className="hero-right">
          <GraphModulesVisualization />
        </section>
      </main>

      <LogoTicker />
    </div>
  );
}
