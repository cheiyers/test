import { CirclesVisualization } from "./components/CirclesVisualization";
import { Header } from "./components/Header";
import { LogoTicker } from "./components/LogoTicker";
import { TypewriterHeading } from "./components/TypewriterHeading";

const HEADING =
  "Unlock Top Marketing Talent You Thought Was Out of Reach -- Now Just One Click Away!";

export default function App() {
  return (
    <div className="app">
      <Header />

      <main className="hero">
        <section className="hero-left anim-fade-up">
          <TypewriterHeading text={HEADING} darkChars={67} />

          <div className="cta-block">
            <div className="btn-border-wrap cta-wrap">
              <button className="pill-btn start-btn" type="button">
                <span>Start Project</span>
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

            <div className="david-cursor">
              <svg className="cursor-icon" width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true">
                <path d="M5 3.5L22.5 12.2L13.8 14.6L10.8 23.5L5 3.5Z" fill="#A068FF" />
              </svg>
              <span className="david-badge">David</span>
            </div>
          </div>
        </section>

        <section className="hero-right">
          <CirclesVisualization />
        </section>
      </main>

      <LogoTicker />
    </div>
  );
}
