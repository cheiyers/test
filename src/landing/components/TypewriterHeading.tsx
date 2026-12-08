import { useEffect, useState } from "react";

type Props = {
  text: string;
  darkChars?: number;
  speedMs?: number;
  delayMs?: number;
};

export function TypewriterHeading({
  text,
  darkChars = 67,
  speedMs = 35,
  delayMs = 400,
}: Props) {
  const [count, setCount] = useState(0);
  const [started, setStarted] = useState(false);
  const done = count >= text.length;

  useEffect(() => {
    const timer = window.setTimeout(() => setStarted(true), delayMs);
    return () => window.clearTimeout(timer);
  }, [delayMs]);

  useEffect(() => {
    if (!started || done) return;
    const timer = window.setTimeout(() => setCount((c) => c + 1), speedMs);
    return () => window.clearTimeout(timer);
  }, [started, count, done, speedMs]);

  const typed = text.slice(0, count);
  const dark = typed.slice(0, darkChars);
  const light = typed.slice(darkChars);

  return (
    <h1 className="hero-heading">
      <span className="heading-dark">{dark}</span>
      <span className="heading-light">{light}</span>
      {!done ? <span className="type-cursor" aria-hidden="true" /> : null}
    </h1>
  );
}
