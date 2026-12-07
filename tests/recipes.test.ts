import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { DecisionRecipe } from "../shared/protocol";
import { parseRecipe } from "../src/lib/recipes";

// The built-in kits now live in Java (KitCatalog). This fixture is what GET /api/kits returns;
// KitCatalogTest checks the Java side produces exactly the same JSON.
const kits = JSON.parse(readFileSync(new URL("../shared/fixtures/project-kits.json", import.meta.url), "utf8")) as DecisionRecipe[];

describe("project kits received inside a notebook", () => {
  it("accepts every kit the server ships", () => {
    for (const kit of kits) expect(parseRecipe(JSON.parse(JSON.stringify(kit)))).toEqual(kit);
  });

  it("rejects malformed or unsafe-shaped kit documents", () => {
    expect(() => parseRecipe({ schemaVersion: 1 })).toThrow(/phase guidance/i);
    expect(() => parseRecipe({ ...kits[0], name: "" })).toThrow(/name/i);
    expect(parseRecipe({ ...kits[0], voteCount: 3 })).not.toHaveProperty("voteCount");
    expect(parseRecipe({ ...kits[0], execute: "alert(1)", remoteAsset: "https://example.com/x.js" })).not.toHaveProperty("execute");
  });
});
