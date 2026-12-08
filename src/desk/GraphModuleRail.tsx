import { useEffect, useMemo, useRef } from "react";
import type { ModuleId } from "./ModuleWorkspace";

export type RailModule = {
  id: ModuleId;
  en: string;
  zh: string;
  desc: string;
};

type Props = {
  modules: RailModule[];
  active: ModuleId;
  done: Partial<Record<ModuleId, boolean>>;
  providerLabel: (provider?: string) => string;
  getProvider: (id: ModuleId) => string | undefined;
  isReady: (id: ModuleId) => boolean;
  onSelect: (id: ModuleId) => void;
};

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  a: number;
  hue: number;
};

const TONES: Record<ModuleId, string> = {
  analyze: "#7dd3fc",
  plan: "#c4b5fd",
  assets: "#f9a8d4",
  prompt: "#86efac",
  generate: "#fcd34d",
};

function createParticles(count: number): Particle[] {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    vx: (Math.random() - 0.5) * 0.0012,
    vy: (Math.random() - 0.5) * 0.0012,
    r: 0.7 + Math.random() * 1.6,
    a: 0.22 + Math.random() * 0.5,
    hue: 195 + Math.random() * 90,
  }));
}

export function GraphModuleRail({
  modules,
  active,
  done,
  providerLabel,
  getProvider,
  isReady,
  onSelect,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const particles = useMemo(() => createParticles(56), []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(280, Math.floor(rect.width));
      height = Math.max(220, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      const glow = ctx.createRadialGradient(width * 0.5, height * 0.45, 8, width * 0.5, height * 0.5, width * 0.55);
      glow.addColorStop(0, "rgba(90, 120, 255, 0.14)");
      glow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      for (const p of particles) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < 0) p.x = 1;
        if (p.x > 1) p.x = 0;
        if (p.y < 0) p.y = 1;
        if (p.y > 1) p.y = 0;
        const x = p.x * width;
        const y = p.y * height;
        ctx.beginPath();
        ctx.fillStyle = `hsla(${p.hue}, 85%, 70%, ${p.a})`;
        ctx.arc(x, y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.strokeStyle = "rgba(170, 200, 255, 0.14)";
      ctx.lineWidth = 1;
      for (let i = 0; i < particles.length; i += 4) {
        const a = particles[i];
        const b = particles[(i + 9) % particles.length];
        const ax = a.x * width;
        const ay = a.y * height;
        const bx = b.x * width;
        const by = b.y * height;
        const dx = ax - bx;
        const dy = ay - by;
        const d2 = dx * dx + dy * dy;
        if (d2 < 14000) {
          ctx.globalAlpha = 0.18 * (1 - d2 / 14000);
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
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
    const card = el.querySelector<HTMLElement>(`[data-mod="${active}"]`);
    if (!card) return;
    const left = card.offsetLeft - (el.clientWidth - card.clientWidth) / 2;
    el.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active]);

  return (
    <section className="graph-rail" aria-label="图形化模块流水线">
      <canvas ref={canvasRef} className="graph-rail-particles" aria-hidden="true" />
      <div className="graph-rail-head">
        <div className="eyebrow">GRAPH MODULES</div>
        <p>左右滑动选择模块 · 颗粒渲染</p>
      </div>
      <div className="graph-rail-scroller" ref={scrollerRef}>
        {modules.map((mod, index) => {
          const isActive = active === mod.id;
          const isDone = Boolean(done[mod.id]);
          const ready = isReady(mod.id);
          return (
            <button
              key={mod.id}
              type="button"
              data-mod={mod.id}
              className={`graph-rail-card ${isActive ? "active" : ""} ${isDone ? "done" : ""}`}
              style={{ ["--tone" as string]: TONES[mod.id] }}
              onClick={() => onSelect(mod.id)}
            >
              <div className="graph-rail-index">0{index + 1}</div>
              <div className="graph-rail-en">{mod.en}</div>
              <div className="graph-rail-zh">{mod.zh}</div>
              <div className="graph-rail-desc">{mod.desc}</div>
              <div className="graph-rail-tags">
                {isActive ? <span className="tag">使用中</span> : null}
                {isDone ? <span className="tag ok">已完成</span> : null}
                <span className="tag">{providerLabel(getProvider(mod.id))}</span>
                {!ready ? <span className="tag warn">待连接</span> : null}
              </div>
              <div className="graph-rail-grain" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <span key={i} style={{ animationDelay: `${(i % 4) * 0.14}s` }} />
                ))}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
