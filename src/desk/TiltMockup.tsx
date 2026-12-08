import { MouseEvent, ReactNode, useRef, useState } from "react";

type Props = {
  children: ReactNode;
  className?: string;
};

const REST = "perspective(1400px) rotateX(8deg) rotateY(0deg) translateY(0)";

export function TiltMockup({ children, className = "" }: Props) {
  const sceneRef = useRef<HTMLDivElement>(null);
  const [transform, setTransform] = useState(REST);

  function onMove(event: MouseEvent<HTMLDivElement>) {
    const el = sceneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    const rotateY = (x - 0.5) * 16;
    const rotateX = (0.5 - y) * 12 + 4;
    setTransform(
      `perspective(1400px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateY(-4px)`
    );
  }

  function onLeave() {
    setTransform(REST);
  }

  return (
    <div
      ref={sceneRef}
      className={`tilt-scene ${className}`.trim()}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
    >
      <div className="tilt-card" style={{ transform }}>
        <div className="tilt-shine" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
