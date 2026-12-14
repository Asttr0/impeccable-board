// The canvas island (loaded by room.ts): the only part of the UI that is not rendered by Jakarta Faces.
// room.xhtml checks the notebook exists, then loads this script into #root. It must
// run in the browser because it decrypts the notebook with the key from the #fragment.
// First, so Excalidraw loads its fonts from this server.
import "./asset-path";
import React from "react";
import ReactDOM from "react-dom/client";
import { Room } from "./components/Room";
import { libraryMember, takeLibraryReturn } from "./lib/library";
import { claimMember } from "./lib/member";

declare const __BUILD_TIME__: string;
console.info(`[board] canvas built ${__BUILD_TIME__} (three modes)`);

const root = document.getElementById("root")!;
// Back from libraries.excalidraw.com: restore this board's link before it reads its key.
takeLibraryReturn(root.dataset.roomId!);
// Who this tab is (another tab of this browser may already be someone else in this notebook).
void claimMember(root.dataset.roomId!, libraryMember()).then((memberId) => {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <Room roomId={root.dataset.roomId!} memberId={memberId} />
    </React.StrictMode>
  );
});
