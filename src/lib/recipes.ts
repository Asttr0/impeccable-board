import type { DecisionRecipe, OutcomeFieldId, RecipeOutcomeField, RecipePhase } from "../../shared/protocol";

// A "recipe" is a project kit: guidance for each step plus the labels of the plan fields.
// The built-in kits, the kit picker and kit import/export live on the Java server
// (backend/.../kit, Jakarta Faces landing page). This file only re-checks a kit that
// arrives inside the encrypted notebook, which the server cannot see.
const phaseIds: RecipePhase[] = ["private-input", "reveal", "cluster", "commit"];
const outcomeIds: OutcomeFieldId[] = ["decision", "rationale", "dissent", "actions"];

const defaultFields: RecipeOutcomeField[] = [
  { id: "decision", label: "Our big idea", placeholder: "We're going to build / write / make…", required: true },
  { id: "rationale", label: "Why it's worth doing", placeholder: "Because…", required: false },
  { id: "dissent", label: "Open questions", placeholder: "We still need to figure out…", required: false },
  { id: "actions", label: "Tasks", placeholder: "Next step", required: false }
];

function cleanText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) throw new Error(`${field} must be between 1 and ${maxLength} characters.`);
  return cleaned;
}

export function parseRecipe(value: unknown): DecisionRecipe {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Kit must be a JSON object.");
  const input = value as Record<string, unknown>;
  if (input.schemaVersion !== 1) throw new Error("Only kit schema version 1 is supported.");
  const phaseGuidanceInput = input.phaseGuidance as Record<string, unknown> | undefined;
  if (!phaseGuidanceInput || typeof phaseGuidanceInput !== "object") throw new Error("Kit phase guidance is missing.");
  const phaseGuidance = Object.fromEntries(phaseIds.map((phase) => [phase, cleanText(phaseGuidanceInput[phase], `${phase} guidance`, 280)])) as Record<RecipePhase, string>;
  if (!Array.isArray(input.outcomeFields)) throw new Error("Kit plan fields are missing.");
  const fieldsById = new Map<string, Record<string, unknown>>();
  for (const candidate of input.outcomeFields) {
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const field = candidate as Record<string, unknown>;
      if (typeof field.id === "string") fieldsById.set(field.id, field);
    }
  }
  const outcomeFields = outcomeIds.map((id) => {
    const field = fieldsById.get(id);
    if (!field) throw new Error(`Kit plan field ${id} is missing.`);
    return {
      id,
      label: cleanText(field.label, `${id} label`, 60),
      placeholder: cleanText(field.placeholder, `${id} placeholder`, 160),
      required: Boolean(field.required)
    };
  });
  return {
    schemaVersion: 1,
    id: cleanText(input.id, "Kit id", 80).toLowerCase().replace(/[^a-z0-9-]/g, "-"),
    name: cleanText(input.name, "Kit name", 80),
    description: cleanText(input.description, "Kit description", 240),
    questionPrompt: cleanText(input.questionPrompt, "Question prompt", 240),
    phaseGuidance,
    outcomeFields
  };
}

export function recipeField(recipe: DecisionRecipe | undefined, id: OutcomeFieldId): RecipeOutcomeField {
  return recipe?.outcomeFields.find((field) => field.id === id) ?? defaultFields.find((field) => field.id === id)!;
}
