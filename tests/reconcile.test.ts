import { describe, expect, it } from "vitest";
import { changedElements, reconcileElements } from "../src/lib/reconcile";

describe("scene reconciliation", () => {
  it("keeps the highest Excalidraw element version", () => {
    const current = [{ id: "note", version: 4, versionNonce: 10, text: "new" }];
    const stale = [{ id: "note", version: 3, versionNonce: 99, text: "old" }];
    expect(reconcileElements(current, stale)[0].text).toBe("new");
  });

  it("uses version nonce as a deterministic tie breaker", () => {
    const current = [{ id: "note", version: 4, versionNonce: 10, text: "left" }];
    const incoming = [{ id: "note", version: 4, versionNonce: 11, text: "right" }];
    expect(reconcileElements(current, incoming)[0].text).toBe("right");
  });

  it("emits only changed elements", () => {
    const signatures = new Map<string, string>();
    const scene = [{ id: "a", version: 1, versionNonce: 2 }];
    expect(changedElements(signatures, scene)).toHaveLength(1);
    expect(changedElements(signatures, scene)).toHaveLength(0);
    expect(changedElements(signatures, [{ ...scene[0], version: 2 }])).toHaveLength(1);
  });
});
