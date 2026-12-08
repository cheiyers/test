import { useEffect, useMemo, useRef } from "react";

type ModuleCard = {
  id: string;
  en: string;
  zh: string;
  tone: string;
};

const MODULES: ModuleCard[] = [
  { id: "analyze", en: "ANALYZE", zh: "画面分析", tone: "#7dd3fc" },
  { id: "plan", en: "PLAN", zh: "沟通方案", tone: "#c4b5fd" },
  { id: "assets", en: "ASSETS", zh: "参考出图", tone: "#f9a8d4" },
  { id: "prompt", en: "PROMPT", zh: "提示词", tone: "#86efac" },
  { id: "generate", en: "GENERATE", zh: "视频生成", tone: "#fcd34d" },
];

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  hue: number;
};

function createParticles(count: number, width: number, height: number): Particle[] {
  return Array.from({ length: count }, () => ({
    x: Math.random() * width,
    y: Math.random() * height,
    vx: (Math.random() - 0.5) * 0.35,
    vy: (Math.random() - 0.5) * 0.35,
    r: 0.6 + Math.random() * 1.8,
    a: 0.25 + Math.random() * 0.55,
    hue: 200 + Math.random() * 80,
  }));
}

export function GraphModulesVisualization() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const particles = useMemo(() => createParticles(64, 900, 700), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let frame = 0;
    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect.width));
      height = Math.max(420, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      const grad = ctx.createRadialGradient(
        width * 0.55,
        height * 0.42,
        20,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.7,
      );
      grad.addColorStop(0, "rgba(40, 90, 160, 0.18)");
      grad.addColorStop(0.45, "rgba(20, 20, 36, 0.08)");
      grad.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -10) p.x = width + 10;
        if (p.x > width + 10) p.x = -10;
        if (p.y < -10) p.y = height + 10;
        if (p.y > height + 10) p.y = -10;

        ctx.beginPath();
        ctx.fillStyle = `hsla(${p.hue}, 85%, 70%, ${p.a})`;
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(160, 190, 255, 0.1)";
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i += 3) {
        const a = particles[i];
        const b = particles[(i + 7) % particles.length];
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < 12000) {
          ctx.globalAlpha = 0.12 * (1 - d2 / 12000);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      // drifting glyph nodes
      for (let i = 0; i < 5; i += 1) {
        const x = width * (0.18 + i * 0.16) + Math.sin(frame * 0.01 + i) * 8;
        const y = height * 0.28 + Math.cos(frame * 0.012 + i * 0.7) * 18;
        ctx.beginPath();
        ctx.strokeStyle = `hsla(${210 + i * 18}, 90%, 72%, 0.35)`;
        ctx.lineWidth = 1.2;
        ctx.arc(x, y, 14 + (i % 3) * 4, 0, Math.PI * 2);
        ctx.stroke();
      }

      raf = window.requestAnimationFrame(draw);
    };

    resize();
    draw();
    window.addEventListener("resize", resize);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [particles]);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let timer = 0;
    const auto = () => {
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      const next = el.scrollLeft + 1.1;
      el.scrollLeft = next >= max ? 0 : next;
      timer = window.requestAnimationFrame(auto);
    };
    timer = window.requestAnimationFrame(auto);
    const pause = () => window.cancelAnimationFrame(timer);
    const resume = () => {
      window.cancelAnimationFrame(timer);
      timer = window.requestAnimationFrame(auto);
    };
    el.addEventListener("pointerenter", pause);
    el.addEventListener("pointerleave", resume);
    return () => {
      window.cancelAnimationFrame(timer);
      el.removeEventListener("pointerenter", pause);
      el.removeEventListener("pointerleave", resume);
    };
  }, []);

  return (
    <div className="graph-stage anim-scale-in" aria-label="图形化创作模块">
      <canvas ref={canvasRef} className="graph-particles" aria-hidden="true" />
      <div className="graph-veil" aria-hidden="true" />
      <div className="graph-copy">
        <div className="graph-kicker">GRAPH MODULES</div>
        <h2>流水线模块 · 颗粒渲染</h2>
        <p>左右滑动浏览五个图形化创作节点</p>
      </div>
      <div className="graph-scroller" ref={scrollerRef}>
        {MODULES.map((mod, index) => (
          <article
            key={mod.id}
            className="graph-card"
            style={{ ["--tone" as string]: mod.tone, animationDelay: `${0.15 + index * 0.08}s` }}
          >
            <div className="graph-card-index">0{index + 1}</div>
            <div className="graph-card-en">{mod.en}</div>
            <div className="graph-card-zh">{mod.zh}</div>
            <div className="graph-card-grid" aria-hidden="true">
              {Array.from({ length: 16 }, (_, i) => (
                <span key={i} style={{ animationDelay: `${(i % 5) * 0.12}s` }} />
              ))}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
