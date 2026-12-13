// The invite page loads this: it starts the braille swirl background on every canvas[data-plasma]
// and draws the QR codes for the share links. Its CSS (assets/plasma.css) is also linked by
// room.xhtml for the canvas island's transition screens.
import "./stage.css";
import qrcode from "qrcode-generator";
import { startPlasma } from "./lib/plasma";

for (const canvas of document.querySelectorAll<HTMLCanvasElement>("canvas[data-plasma]")) {
  startPlasma(canvas);
}

// QR codes: made here in the browser from the full link, key included, so nothing is sent anywhere.
const dialog = document.querySelector<HTMLDialogElement>("[data-qr-dialog]");
const code = dialog?.querySelector<HTMLElement>("[data-qr-code]");
const title = dialog?.querySelector<HTMLElement>("[data-qr-title]");
for (const button of document.querySelectorAll<HTMLButtonElement>("[data-qr]")) {
  button.addEventListener("click", () => {
    const url = button.dataset.url;
    if (!dialog || !code || !url) return;
    const qr = qrcode(0, "M");
    qr.addData(url);
    qr.make();
    code.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    if (title) title.textContent = `${button.dataset.qrLabel ?? "Scan"} link`;
    dialog.showModal();
  });
}
dialog?.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
