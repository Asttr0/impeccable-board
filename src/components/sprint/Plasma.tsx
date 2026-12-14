import { useEffect, useRef } from "react";
import { startPlasma } from "../../lib/plasma";

/** The animated braille swirl behind a transition screen. Put it first inside a `.plasma-stage`. */
export function Plasma() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? startPlasma(ref.current) : undefined), []);
  return <canvas ref={ref} className="plasma" aria-hidden="true" />;
}
