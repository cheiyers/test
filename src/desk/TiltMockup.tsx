import { ReactNode } from "react";

type Props = {
  children: ReactNode;
  className?: string;
};

/** Flat product mockup frame — no 3D tilt; hover dynamics live on borders/buttons via CSS. */
export function TiltMockup({ children, className = "" }: Props) {
  return (
    <div className={`tilt-scene ${className}`.trim()}>
      <div className="tilt-card">
        <div className="tilt-shine" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}
