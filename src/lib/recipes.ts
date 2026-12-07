import type { DecisionRecipe, OutcomeFieldId, RecipeOutcomeField, RecipePhase } from "../../shared/protocol";

// A "recipe" is a project kit: guidance for each step plus the labels of the plan fields.
const phaseIds: RecipePhase[] = ["private-input", "reveal", "cluster", "commit"];
const outcomeIds: OutcomeFieldId[] = ["decision", "rationale", "dissent", "actions"];

const defaultFields: RecipeOutcomeField[] = [
  { id: "decision", label: "Our big idea", placeholder: "We're going to build / write / make…", required: true },
  { id: "rationale", label: "Why it's worth doing", placeholder: "Because…", required: false },
  { id: "dissent", label: "Open questions", placeholder: "We still need to figure out…", required: false },
  { id: "actions", label: "Tasks", placeholder: "Next step", required: false }
];

function recipe(
  id: string,
  name: string,
  description: string,
  questionPrompt: string,
  guidance: Record<RecipePhase, string>,
  fields: Partial<Record<OutcomeFieldId, Partial<RecipeOutcomeField>>> = {}
): DecisionRecipe {
  return {
    schemaVersion: 1,
    id,
    name,
    description,
    questionPrompt,
    phaseGuidance: guidance,
    outcomeFields: defaultFields.map((field) => ({ ...field, ...fields[field.id], id: field.id }))
  };
}

export const builtInRecipes: DecisionRecipe[] = [
  recipe(
    "group-project-kickoff",
    "Group project kickoff",
    "Pick a topic everyone is excited about and split the work fairly.",
    "What should our group project be about?",
    {
      "private-input": "Write every topic you'd enjoy, one per note. Weird ideas welcome.",
      reveal: "Share the ideas you'd actually want to spend a month on.",
      cluster: "Group similar topics, then stamp the ones that excite you.",
      commit: "Write down the topic, who does what, and when it's due."
    },
    { decision: { label: "Our topic" } }
  ),
  recipe(
    "hackathon-sprint",
    "Hackathon idea sprint",
    "Go from a blank page to a buildable idea in under an hour.",
    "What could we build this weekend?",
    {
      "private-input": "Think of problems you or your friends have. One per note, fast.",
      reveal: "Share the problems worth solving, plus any wild solutions.",
      cluster: "Group by problem and stamp the ideas you could demo by Sunday.",
      commit: "Name the idea, the smallest demo, and who builds which part."
    },
    { decision: { label: "What we're building" }, rationale: { label: "Who it helps" }, dissent: { label: "Risky bits" } }
  ),
  recipe(
    "research-paper",
    "Research paper plan",
    "Narrow a broad subject into one question you can answer.",
    "What question will our paper answer?",
    {
      "private-input": "Note questions, sources you know, and angles that interest you.",
      reveal: "Share questions you could find real sources for.",
      cluster: "Group by theme and spot the question with the best evidence.",
      commit: "Write the research question, the thesis, and who reads what."
    },
    { decision: { label: "Research question" }, rationale: { label: "Working thesis" }, dissent: { label: "Sources to find" } }
  ),
  recipe(
    "class-presentation",
    "Class presentation",
    "Plan the story, the slides, and who presents each part.",
    "What story should our presentation tell?",
    {
      "private-input": "Write points, examples, and visuals that could go in the talk.",
      reveal: "Share the points the audience must remember.",
      cluster: "Group points into sections and order them into a story.",
      commit: "Lock the outline and assign each section to a presenter."
    },
    { decision: { label: "Main message" }, rationale: { label: "Outline" }, dissent: { label: "Things to rehearse" } }
  )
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

export function cloneRecipe(value: DecisionRecipe): DecisionRecipe {
  return parseRecipe(JSON.parse(JSON.stringify(value)));
}

export function recipeField(recipe: DecisionRecipe | undefined, id: OutcomeFieldId): RecipeOutcomeField {
  return recipe?.outcomeFields.find((field) => field.id === id) ?? defaultFields.find((field) => field.id === id)!;
}
