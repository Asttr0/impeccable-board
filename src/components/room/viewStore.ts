import { useSyncExternalStore } from "react";

/** The canvas viewport and tool state, kept outside React so panning doesn't re-render the whole room. */
export interface ViewState {
  scrollX: number;
  scrollY: number;
  zoom: number;
  width: number;
  height: number;
  activeTool: string;
  selectedIds: string[];
}

export class ViewStore {
  private state: ViewState = { scrollX: 0, scrollY: 0, zoom: 1, width: 0, height: 0, activeTool: "selection", selectedIds: [] };
  private listeners = new Set<() => void>();

  get = () => this.state;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  /** Update from Excalidraw's appState; listeners only fire when something visible changed. */
  fromAppState(appState: any) {
    const selectedIds = Object.keys(appState.selectedElementIds ?? {}).filter((id) => appState.selectedElementIds[id]).sort();
    const next: ViewState = {
      scrollX: appState.scrollX ?? 0,
      scrollY: appState.scrollY ?? 0,
      zoom: appState.zoom?.value ?? 1,
      width: appState.width ?? 0,
      height: appState.height ?? 0,
      activeTool: appState.activeTool?.type ?? "selection",
      selectedIds
    };
    const prev = this.state;
    if (prev.scrollX === next.scrollX && prev.scrollY === next.scrollY && prev.zoom === next.zoom && prev.width === next.width
      && prev.height === next.height && prev.activeTool === next.activeTool && prev.selectedIds.join() === next.selectedIds.join()) return;
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  /** Scene coordinates of the middle of the visible canvas. */
  center() {
    const { scrollX, scrollY, zoom, width, height } = this.state;
    return { x: width / 2 / zoom - scrollX, y: height / 2 / zoom - scrollY };
  }
}

export function useView(store: ViewStore): ViewState {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
