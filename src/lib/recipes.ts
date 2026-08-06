import type { DecisionRecipe, OutcomeFieldId, RecipeOutcomeField, RecipePhase } from "../../shared/protocol";

const phaseIds: RecipePhase[] = ["private-input", "reveal", "cluster", "vote", "commit"];
const outcomeIds: OutcomeFieldId[] = ["decision", "rationale", "dissent", "actions"];

const defaultFields: RecipeOutcomeField[] = [
  { id: "decision", label: "Decision", placeholder: "We will…", required: true },
  { id: "rationale", label: "Rationale", placeholder: "Because…", required: true },
  { id: "dissent", label: "Risks or dissent", placeholder: "We still need to watch…", required: false },
  { id: "actions", label: "Actions", placeholder: "Next step", required: false }
];

function recipe(
  id: string,
  name: string,
  description: string,
  questionPrompt: string,
  voteCount: number,
  guidance: Record<RecipePhase, string>,
  fields: Partial<Record<OutcomeFieldId, Partial<RecipeOutcomeField>>> = {}
): DecisionRecipe {
  return {
    schemaVersion: 1,
    id,
    name,
    description,
    questionPrompt,
    voteCount,
    phaseGuidance: guidance,
    outcomeFields: defaultFields.map((field) => ({ ...field, ...fields[field.id], id: field.id }))
  };
}

export const builtInRecipes: DecisionRecipe[] = [
  recipe(
    "product-tradeoff",
    "Product tradeoff",
    "Compare options without hiding costs or dissent.",
    "Which option best balances user value, effort, risk, and reversibility?",
    3,
    {
      "private-input": "Write one benefit, cost, risk, or unknown per note.",
      reveal: "Reveal the evidence you want the group to consider.",
      cluster: "Group evidence by option and label tradeoffs plainly.",
      vote: "Vote for the evidence and options that should drive the decision.",
      commit: "Name the chosen option, why it wins, and what would reverse it."
    }
  ),
  recipe(
    "retrospective-action-plan",
    "Retrospective action plan",
    "Turn reflection into a small number of owned improvements.",
    "What should we change after this cycle?",
    3,
    {
      "private-input": "Capture what helped, what hurt, and what surprised you.",
      reveal: "Share the signals that matter most, not every passing thought.",
      cluster: "Group notes into recurring patterns and system causes.",
      vote: "Vote for changes with the best impact-to-effort ratio.",
      commit: "Choose a few experiments with owners and review dates."
    },
    { decision: { label: "Improvement plan", placeholder: "This cycle we will change…" } }
  ),
  recipe(
    "risk-review",
    "Risk review",
    "Surface uncertainty, rank exposure, and agree mitigations.",
    "Which risks could prevent this plan from succeeding?",
    4,
    {
      "private-input": "Write threats, failure modes, assumptions, and early warnings.",
      reveal: "Reveal risks independently before discussing likelihood.",
      cluster: "Group risks by cause, impact, and shared mitigation.",
      vote: "Vote for the risks needing active treatment now.",
      commit: "Record accepted risks, mitigations, triggers, and owners."
    },
    { dissent: { label: "Accepted risks", placeholder: "We knowingly accept…", required: true } }
  ),
  recipe(
    "technical-decision-record",
    "Technical decision record",
    "Capture context, alternatives, consequences, and follow-through.",
    "Which technical approach should we adopt, and why?",
    3,
    {
      "private-input": "Capture constraints, quality attributes, and candidate approaches.",
      reveal: "Reveal evidence and assumptions before advocating a solution.",
      cluster: "Organize notes by approach, constraint, and consequence.",
      vote: "Vote for the evidence and approach that best fit the constraints.",
      commit: "Record the decision, rationale, consequences, and follow-up work."
    },
    { dissent: { label: "Consequences and dissent", placeholder: "This choice means…" } }
  )
];

function cleanText(value: unknown, field: string, maxLength: number): string {
  if (typeof value !== "string") throw new Error(`${field} must be text.`);
  const cleaned = value.trim();
  if (!cleaned || cleaned.length > maxLength) throw new Error(`${field} must be between 1 and ${maxLength} characters.`);
  return cleaned;
}

export function parseRecipe(value: unknown): DecisionRecipe {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Recipe must be a JSON object.");
  const input = value as Record<string, unknown>;
  if (input.schemaVersion !== 1) throw new Error("Only recipe schema version 1 is supported.");
  const phaseGuidanceInput = input.phaseGuidance as Record<string, unknown> | undefined;
  if (!phaseGuidanceInput || typeof phaseGuidanceInput !== "object") throw new Error("Recipe phase guidance is missing.");
  const phaseGuidance = Object.fromEntries(phaseIds.map((phase) => [phase, cleanText(phaseGuidanceInput[phase], `${phase} guidance`, 280)])) as Record<RecipePhase, string>;
  if (!Array.isArray(input.outcomeFields)) throw new Error("Recipe outcome fields are missing.");
  const fieldsById = new Map<string, Record<string, unknown>>();
  for (const candidate of input.outcomeFields) {
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) {
      const field = candidate as Record<string, unknown>;
      if (typeof field.id === "string") fieldsById.set(field.id, field);
    }
  }
  const outcomeFields = outcomeIds.map((id) => {
    const field = fieldsById.get(id);
    if (!field) throw new Error(`Recipe outcome field ${id} is missing.`);
    return {
      id,
      label: cleanText(field.label, `${id} label`, 60),
      placeholder: cleanText(field.placeholder, `${id} placeholder`, 160),
      required: Boolean(field.required)
    };
  });
  const voteCount = Number(input.voteCount);
  if (!Number.isInteger(voteCount) || voteCount < 1 || voteCount > 10) throw new Error("Vote count must be a whole number from 1 to 10.");
  return {
    schemaVersion: 1,
    id: cleanText(input.id, "Recipe id", 80).toLowerCase().replace(/[^a-z0-9-]/g, "-"),
    name: cleanText(input.name, "Recipe name", 80),
    description: cleanText(input.description, "Recipe description", 240),
    questionPrompt: cleanText(input.questionPrompt, "Question prompt", 240),
    voteCount,
    phaseGuidance,
    outcomeFields
  };
}

export function cloneRecipe(value: DecisionRecipe): DecisionRecipe {
  return parseRecipe(JSON.parse(JSON.stringify(value)));
}

export function recipeField(recipe: DecisionRecipe | undefined, id: OutcomeFieldId): RecipeOutcomeField {
  return recipe?.outcomeFields.find((field) => field.id === id) ?? defaultFields.find((field) => field.id === id)!;
}
