/*
 * Excalidraw's shape library, made to work with our secret-in-the-#fragment links.
 *
 * "Browse libraries" opens libraries.excalidraw.com, and its "Add to Excalidraw" button sends
 * the browser back to this page as /r/<room>#addLibrary=<url>. That replaces our #key=…&cap=…,
 * so the board couldn't open. Now, when you open the library, the board remembers its own
 * #fragment in this browser for an hour; on the way back we restore it, and the library to add
 * is queued for whichever tab of the board picks it up first. The library you build up is
 * kept in this browser, like on excalidraw.com.
 */

const LIBRARY = "impeccable-board:library";
const INCOMING = "impeccable-board:incoming-library";
const returnKey = (roomId: string) => `impeccable-board:return:${roomId}`;
const HOUR = 60 * 60 * 1000;
const LIBRARY_HOST = "https://libraries.excalidraw.com/";

export function savedLibrary(): any[] {
  try { return JSON.parse(localStorage.getItem(LIBRARY) ?? "[]"); } catch { return []; }
}

export function saveLibrary(items: readonly unknown[]): void {
  try { localStorage.setItem(LIBRARY, JSON.stringify(items)); } catch { /* full or blocked */ }
}

/** Call when the library panel opens: lets a trip to libraries.excalidraw.com come back here. */
export function rememberReturn(roomId: string, memberId?: string): void {
  if (!location.hash.includes("key=")) return;
  try { localStorage.setItem(returnKey(roomId), JSON.stringify({ hash: location.hash, member: memberId, at: Date.now() })); } catch { /* ignore */ }
}

let resumed = false;
let returningMember: string | null = null;
/** The member id of the tab that opened the library: the same person, coming back. */
export function libraryMember(): string | null { return returningMember; }
/** True when this page load is the way back from the library site: go straight to the board. */
export function cameBackFromLibrary(): boolean { return resumed; }

/**
 * Runs before the board starts. Handles a #addLibrary=… return: queues the library and puts the
 * board's own #fragment back. Returns true if a library was queued.
 */
export function takeLibraryReturn(roomId: string): boolean {
  const params = new URLSearchParams(location.hash.slice(1));
  const url = params.get("addLibrary");
  if (!url) return false;
  if (url.startsWith(LIBRARY_HOST)) {
    try { localStorage.setItem(INCOMING, JSON.stringify({ url, at: Date.now() })); } catch { /* ignore */ }
  }
  try {
    const stash = JSON.parse(localStorage.getItem(returnKey(roomId)) ?? "null") as { hash?: string; member?: string; at?: number } | null;
    if (stash?.hash && stash.at && Date.now() - stash.at < HOUR) {
      localStorage.removeItem(returnKey(roomId));
      history.replaceState(null, "", location.pathname + location.search + stash.hash);
      resumed = true;
      returningMember = typeof stash.member === "string" ? stash.member : null;
    } else {
      history.replaceState(null, "", location.pathname + location.search);
    }
  } catch { /* ignore */ }
  return url.startsWith(LIBRARY_HOST);
}

/** The library waiting to be added, if any (taken, so only one tab adds it). */
export function takeIncomingLibrary(): string | null {
  try {
    const incoming = JSON.parse(localStorage.getItem(INCOMING) ?? "null") as { url?: string; at?: number } | null;
    if (!incoming?.url) return null;
    localStorage.removeItem(INCOMING);
    if (!incoming.at || Date.now() - incoming.at > 10 * 60 * 1000 || !incoming.url.startsWith(LIBRARY_HOST)) return null;
    return incoming.url;
  } catch { return null; }
}

export const INCOMING_LIBRARY_KEY = INCOMING;

export async function fetchLibrary(url: string): Promise<Blob> {
  const response = await fetch(url, { credentials: "omit" });
  if (!response.ok) throw new Error(`The library didn't download (${response.status}).`);
  return response.blob();
}
