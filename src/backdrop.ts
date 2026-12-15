// The landing page loads this, and assets/backdrop.css for its fonts. It starts the transition
// screens' braille background behind the hero. The background follows <html data-stage>,
// which page.js sets from the chosen mode, so picking a card previews that mode's look.
import "./landing.css";
import { startPlasma } from "./lib/plasma";

for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-plasma]")) {
  startPlasma(canvas);
}
