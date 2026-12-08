import { useCountUp } from "../hooks/useCountUp";

type Avatar = {
  src: string;
  orbit: 1 | 2 | 3 | 4;
  deg: number;
  radius: number;
  size?: number;
  shape: "round" | "square" | "square-lg";
  glow: string;
  delay: string;
};

const AVATARS: Avatar[] = [
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/aa51718fb3af3637e6d666b6543fc27a175fada6.png",
    orbit: 1,
    deg: 270,
    radius: 177,
    shape: "square",
    glow: "purple",
    delay: "0.6s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/ca755f7f93c1126fb8bdbf99ab364a33aa9ab272.png",
    orbit: 2,
    deg: 60,
    radius: 251,
    shape: "round",
    glow: "yellow",
    delay: "0.8s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/dc01064c7093dcc32674876ee3cf5e41c4a485c6.png",
    orbit: 2,
    deg: 180,
    radius: 251,
    size: 78,
    shape: "round",
    glow: "pink",
    delay: "1.0s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/d5470a58b02388336141575048720f19a50de832.png",
    orbit: 2,
    deg: 300,
    radius: 251,
    shape: "square",
    glow: "blue",
    delay: "1.2s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/018736aa5d0275c4ce56cfebaf2ae3007d81ca1e.png",
    orbit: 3,
    deg: 130,
    radius: 325,
    size: 88,
    shape: "round",
    glow: "pink",
    delay: "1.4s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/c76d8a0b99676de31c014344bfaf75bad090758d.png",
    orbit: 4,
    deg: 30,
    radius: 399,
    shape: "round",
    glow: "purple",
    delay: "1.6s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/7b1b5f039de7b54cc9913e96c1923c3b15a157fa.png",
    orbit: 4,
    deg: 95,
    radius: 399,
    size: 88,
    shape: "square-lg",
    glow: "orange",
    delay: "1.9s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/9ae171d8895199349755c43fbff00e122221a027.png",
    orbit: 4,
    deg: 220,
    radius: 399,
    size: 88,
    shape: "square-lg",
    glow: "pink",
    delay: "2.1s",
  },
  {
    src: "https://polo-pecan-73837341.figma.site/_assets/v11/926c9eb7b4bc1df846fa0e39f0b0dc3fefd80671.png",
    orbit: 4,
    deg: 320,
    radius: 399,
    shape: "round",
    glow: "purple",
    delay: "2.3s",
  },
];

const ORBITS = [
  { id: 1 as const, size: 353, spin: "spin-left", duration: "30s" },
  { id: 2 as const, size: 501, spin: "spin-right", duration: "40s" },
  { id: 3 as const, size: 649, spin: "spin-right", duration: "50s" },
  { id: 4 as const, size: 797, spin: "spin-left", duration: "60s" },
];

export function CirclesVisualization() {
  const count = useCountUp(20, 2000, 1200);

  return (
    <div className="circles-stage anim-scale-in" aria-hidden="false">
      <div className="circles-scale">
        {ORBITS.map((orbit) => (
          <div
            key={orbit.id}
            className={`orbit orbit-${orbit.id} ${orbit.spin}`}
            style={{
              width: orbit.size,
              height: orbit.size,
              animationDuration: orbit.duration,
            }}
          >
            <div className="orbit-ring" />
            {AVATARS.filter((a) => a.orbit === orbit.id).map((avatar) => (
              <div
                key={avatar.src}
                className={`avatar avatar-${avatar.shape} glow-${avatar.glow}`}
                style={{
                  width: avatar.size || 58,
                  height: avatar.size || 58,
                  animationDelay: avatar.delay,
                  transform: `translate(-50%, -50%) rotate(${avatar.deg}deg) translate(${avatar.radius}px) rotate(-${avatar.deg}deg)`,
                }}
              >
                <img src={avatar.src} alt="" />
              </div>
            ))}
            {orbit.id === 1 ? (
              <div className="orbit-center counter-spin" style={{ animationDuration: orbit.duration }}>
                <div className="count-value">{count}k+</div>
                <div className="count-label">Specialists</div>
              </div>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
