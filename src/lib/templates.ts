import { highlighterColors, inkColor, noteSkeleton } from "./notes";

export type TemplateId = "mind-map" | "kickoff" | "swot" | "persona" | "research" | "week";

export const templates: Array<{ id: TemplateId; name: string; description: string; emoji: string }> = [
  { id: "mind-map", name: "Mind map", description: "One topic in the middle, ideas branching out.", emoji: "🕸️" },
  { id: "kickoff", name: "Project kickoff", description: "Goal, scope, roles and milestones.", emoji: "🚀" },
  { id: "swot", name: "SWOT", description: "Strengths, weaknesses, opportunities, threats.", emoji: "🧭" },
  { id: "persona", name: "User persona", description: "Who you're building for and what they need.", emoji: "🙋" },
  { id: "research", name: "Research plan", description: "Question, sources, method and timeline.", emoji: "🔎" },
  { id: "week", name: "Week planner", description: "Five days, one column each.", emoji: "🗓️" }
];

type Skeleton = Record<string, any>;

let counter = 0;
function uid(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/** A labelled section (Excalidraw frame) holding starter sticky notes. */
function section(x: number, y: number, width: number, name: string, prompts: string[], fill: string): Skeleton[] {
  const notes = prompts.map((prompt, index) => noteSkeleton({ id: uid("t"), x: x + 20, y: y + 24 + index * 150, text: prompt, fill, width: width - 40, height: 130, fontSize: 18 }));
  const height = Math.max(200, 48 + prompts.length * 150);
  return [...notes, { type: "frame", id: uid("frame"), x, y, width, height, name, children: notes.map((note) => note.id) }];
}

function columns(x: number, y: number, specs: Array<[string, string[]]>, width = 260, gap = 40): Skeleton[] {
  return specs.flatMap(([name, prompts], index) => section(x + index * (width + gap), y, width, name, prompts, highlighterColors[index % highlighterColors.length].fill));
}

function mindMap(x: number, y: number, topic: string): Skeleton[] {
  const centerId = uid("center");
  const cx = x + 420;
  const cy = y + 300;
  const center = {
    type: "ellipse", id: centerId, x: cx - 140, y: cy - 70, width: 280, height: 140,
    backgroundColor: "#ffffff", strokeColor: inkColor, strokeWidth: 2, fillStyle: "solid", roughness: 0,
    label: { text: topic.slice(0, 80) || "Our topic", fontSize: 22, strokeColor: inkColor }
  };
  const branches = Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 6 - Math.PI / 2;
    const nx = cx + Math.cos(angle) * 360 - 90;
    const ny = cy + Math.sin(angle) * 250 - 55;
    return noteSkeleton({ id: uid("t"), x: nx, y: ny, width: 180, height: 110, fontSize: 18, text: "Branch idea", fill: highlighterColors[index % highlighterColors.length].fill });
  });
  // Plain arrows from the edge of the topic bubble towards each branch note (no binding, so they never cross the label).
  const arrows = branches.map((branch) => {
    const bx = branch.x + branch.width / 2;
    const by = branch.y + branch.height / 2;
    const angle = Math.atan2(by - cy, bx - cx);
    const sx = cx + Math.cos(angle) * 150;
    const sy = cy + Math.sin(angle) * 78;
    const ex = bx - Math.cos(angle) * 105;
    const ey = by - Math.sin(angle) * 70;
    return {
      type: "arrow", id: uid("arrow"), x: sx, y: sy, width: Math.abs(ex - sx), height: Math.abs(ey - sy),
      points: [[0, 0], [ex - sx, ey - sy]], strokeColor: inkColor, strokeWidth: 2, roughness: 0, endArrowhead: null
    };
  });
  return [center, ...branches, ...arrows];
}

export function templateSkeletons(id: TemplateId, x: number, y: number, topic = ""): Skeleton[] {
  switch (id) {
    case "mind-map": return mindMap(x, y, topic);
    case "kickoff": return columns(x, y, [
      ["🎯 Goal", ["What are we making?", "How will we know it's good?"]],
      ["📦 Scope", ["Must have", "Nice to have", "Not doing"]],
      ["🧑‍🤝‍🧑 Roles", ["Who leads?", "Who designs / writes / builds?"]],
      ["🏁 Milestones", ["Draft due", "Final due"]]
    ]);
    case "swot": return [
      ...section(x, y, 340, "💪 Strengths", ["What are we good at?"], highlighterColors[2].fill),
      ...section(x + 380, y, 340, "🩹 Weaknesses", ["Where could we struggle?"], highlighterColors[1].fill),
      ...section(x, y + 260, 340, "🌱 Opportunities", ["What could help us?"], highlighterColors[3].fill),
      ...section(x + 380, y + 260, 340, "⚡ Threats", ["What could get in the way?"], highlighterColors[5].fill)
    ];
    case "persona": return columns(x, y, [
      ["🙋 Who", ["Name, age, what they study"]],
      ["🎯 Goals", ["What do they want to get done?"]],
      ["😤 Frustrations", ["What annoys them today?"]],
      ["📅 A day in their life", ["Morning", "Evening"]]
    ]);
    case "research": return columns(x, y, [
      ["❓ Question", ["What exactly are we asking?"]],
      ["📚 Sources", ["Paper / book / dataset", "Who reads it?"]],
      ["🧪 Method", ["How will we answer it?"]],
      ["⏳ Timeline", ["Week 1", "Week 2", "Week 3"]]
    ]);
    case "week": return columns(x, y, ["Mon", "Tue", "Wed", "Thu", "Fri"].map((day) => [day, ["To do"]] as [string, string[]]), 220, 24);
  }
}
