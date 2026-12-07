// The canvas island: the only part of the UI that is not rendered by Jakarta Faces.
// room.xhtml checks the notebook exists, then loads this script into #root. It must
// run in the browser because it decrypts the notebook with the key from the #fragment.
import React from "react";
import ReactDOM from "react-dom/client";
import "@excalidraw/excalidraw/index.css";
import "./room.css";
import { Room } from "./components/Room";

(window as Window & { EXCALIDRAW_ASSET_PATH?: string }).EXCALIDRAW_ASSET_PATH = `${location.origin}/`;

const root = document.getElementById("root")!;
ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <Room roomId={root.dataset.roomId!} />
  </React.StrictMode>
);
