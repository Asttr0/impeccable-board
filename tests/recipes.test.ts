import { describe, expect, it } from "vitest";
import { builtInRecipes, cloneRecipe, parseRecipe } from "../src/lib/recipes";

describe("project kits", () => {
  it("round-trips every built-in recipe through the portable schema", () => {
    for (const recipe of builtInRecipes) expect(parseRecipe(JSON.parse(JSON.stringify(recipe)))).toEqual(recipe);
  });

  it("clones recipes without sharing editable nested values", () => {
    const original = builtInRecipes[0];
    const clone = cloneRecipe(original);
    clone.phaseGuidance.cluster = "Changed locally";
    expect(original.phaseGuidance.cluster).not.toBe("Changed locally");
  });

  it("rejects malformed or unsafe-shaped recipe documents", () => {
    expect(() => parseRecipe({ schemaVersion: 1 })).toThrow(/phase guidance/i);
    expect(() => parseRecipe({ ...builtInRecipes[0], name: "" })).toThrow(/name/i);
    expect(parseRecipe({ ...builtInRecipes[0], voteCount: 3 })).not.toHaveProperty("voteCount");
    expect(parseRecipe({ ...builtInRecipes[0], execute: "alert(1)", remoteAsset: "https://example.com/x.js" })).not.toHaveProperty("execute");
  });
});
