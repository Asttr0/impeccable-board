// The landing page loads this: the transition screens' braille background behind the hero.
// It follows <html data-stage>, which page.js sets from the chosen mode, so picking a card
// previews that mode's look.
import { startPlasma } from "./lib/plasma";

for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-plasma]")) {
  startPlasma(canvas);
}
