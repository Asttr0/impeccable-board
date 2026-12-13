// The canvas island: the only part of the UI that is not rendered by Jakarta Faces.
// room.xhtml checks the notebook exists, then loads this script into #root. It must
// run in the browser because it decrypts the notebook with the key from the #fragment.
// First, so Excalidraw loads its fonts from this server.
import "./asset-path";
import React from "react";
import ReactDOM from "react-dom/client";
import "@excalidraw/excalidraw/index.css";
import "./room.css";
import "@fontsource/lobster-two/400.css";
import "@fontsource/lobster-two/700.css";
import "@fontsource/lobster-two/400-italic.css";
import "@fontsource/lobster-two/700-italic.css";
// stage.css (plasma + glint buttons) is shipped as assets/plasma.css, linked by room.xhtml.
import "./sprint.css";
import { Room } from "./components/Room";

declare const __BUILD_TIME__: string;
console.info(`[board] canvas built ${__BUILD_TIME__} (three modes)`);

const root = document.getElementById("root")!;
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <Room roomId={root.dataset.roomId!} />
  </React.StrictMode>
);
