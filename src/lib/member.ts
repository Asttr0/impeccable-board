/*
 * Who you are in a notebook. Each person gets their own id: it owns their private
 * brainstorming board, their ideas and their vote.
 *
 * The id lives in this tab (sessionStorage), so a reload keeps it, and is also remembered
 * in the browser (localStorage), so reopening the link later gets you your board back.
 * But two people can test in two tabs of the same browser: before using a remembered id,
 * we ask the other open tabs of this notebook whether one of them already has it. If so,
 * this tab is somebody else and gets a fresh id.
 */
import { memberIdFor } from "./sprint";

const tabKey = (roomId: string) => `impeccable-board:member:${roomId}`;
const VALID = /^[\w-]{8,64}$/;
const tab = crypto.randomUUID();

function stored(storage: Storage, key: string): string | null {
  try { const value = storage.getItem(key); return value && VALID.test(value) ? value : null; } catch { return null; }
}

function keep(roomId: string, id: string): void {
  try { sessionStorage.setItem(tabKey(roomId), id); } catch { /* ignore */ }
  try { localStorage.setItem(tabKey(roomId), id); } catch { /* ignore */ }
}

/**
 * Resolves this tab's member id. `inherited` is the id of the tab that went to the
 * library site: the same person coming back, so it is used as it is.
 */
export async function claimMember(roomId: string, inherited?: string | null): Promise<string> {
  let id = inherited && VALID.test(inherited) ? inherited : stored(sessionStorage, tabKey(roomId)) ?? stored(localStorage, tabKey(roomId)) ?? memberIdFor(roomId);
  if (typeof BroadcastChannel === "undefined") { keep(roomId, id); return id; }
  const channel = new BroadcastChannel(`impeccable-board:members:${roomId}`);
  let mine = id;
  let taken = false;
  channel.onmessage = (event) => {
    const message = event.data as { type?: string; id?: string; tab?: string } | null;
    if (!message || message.tab === tab) return;
    if (message.type === "claim" && message.id === mine) channel.postMessage({ type: "taken", id: mine, tab });
    if (message.type === "taken" && message.id === mine) taken = true;
  };
  if (!inherited) {
    channel.postMessage({ type: "claim", id, tab });
    await new Promise((resolve) => setTimeout(resolve, 180));
    if (taken) id = crypto.randomUUID();
  }
  mine = id;
  keep(roomId, id);
  // The channel stays open so later tabs can ask this one.
  return id;
}
