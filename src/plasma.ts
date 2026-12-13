// The invite page loads this: it starts the plasma on every canvas[data-plasma]. Its CSS
// (assets/plasma.css) is also linked by room.xhtml for the canvas island's transition screens.
import "./stage.css";
import { startPlasma } from "./lib/plasma";

for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-plasma]")) {
  startPlasma(canvas, { braille: canvas.dataset.plasma !== "plain" });
}
