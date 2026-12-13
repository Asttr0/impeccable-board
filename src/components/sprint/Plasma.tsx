import { useEffect, useRef } from "react";
import { startPlasma } from "../../lib/plasma";

/** The animated plasma behind a transition screen. Put it first inside a `.plasma-stage`. */
export function Plasma({ braille = true }: { braille?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? startPlasma(ref.current, { braille }) : undefined), [braille]);
  return <canvas ref={ref} className="plasma" aria-hidden="true" />;
}
