export type SparkKind = "what-if" | "constraint" | "flip" | "mashup" | "audience";

export interface Spark { kind: SparkKind; text: string }

export const sparkKinds: Record<SparkKind, { label: string; emoji: string }> = {
  "what-if": { label: "What if…", emoji: "💭" },
  constraint: { label: "Constraint", emoji: "🧩" },
  flip: { label: "Flip it", emoji: "🔄" },
  mashup: { label: "Mash-up", emoji: "🧪" },
  audience: { label: "New audience", emoji: "👀" }
};

export const sparks: Spark[] = [
  { kind: "what-if", text: "What if it had to work with no internet at all?" },
  { kind: "what-if", text: "What if you only had $20 and one weekend?" },
  { kind: "what-if", text: "What if it was a game instead of a tool?" },
  { kind: "what-if", text: "What if your professor had to use it every day?" },
  { kind: "what-if", text: "What if it lived inside a group chat?" },
  { kind: "what-if", text: "What if it had to be explained in one emoji?" },
  { kind: "what-if", text: "What if it was 10 times bigger? Or 10 times smaller?" },
  { kind: "what-if", text: "What if it had to run on a campus noticeboard?" },
  { kind: "constraint", text: "It must take less than 30 seconds to use." },
  { kind: "constraint", text: "No screens allowed: paper, sound or objects only." },
  { kind: "constraint", text: "It has to work for someone who doesn't speak your language." },
  { kind: "constraint", text: "Make it work with one hand, on a crowded bus." },
  { kind: "constraint", text: "It must be finished in 3 weeks by 3 people." },
  { kind: "constraint", text: "It can't collect any personal data." },
  { kind: "constraint", text: "Use something that already exists on campus." },
  { kind: "flip", text: "Write the worst possible idea. Now flip each part of it." },
  { kind: "flip", text: "What would make this problem much worse? Do the opposite." },
  { kind: "flip", text: "Who loses if this works? Could you help them too?" },
  { kind: "flip", text: "Start from the ending: what does success look like in a year?" },
  { kind: "flip", text: "Remove the most obvious feature. What's left?" },
  { kind: "mashup", text: "Combine your idea with a dating app. What survives?" },
  { kind: "mashup", text: "Cross it with a cooking show." },
  { kind: "mashup", text: "Mix it with the library. Or the gym." },
  { kind: "mashup", text: "Borrow one trick from your favourite video game." },
  { kind: "mashup", text: "Pair two sticky notes on the board at random. Make them one idea." },
  { kind: "audience", text: "Design it for first-year students in their first week." },
  { kind: "audience", text: "Design it for your grandparents." },
  { kind: "audience", text: "Design it for international students." },
  { kind: "audience", text: "Design it for the night-shift campus staff." },
  { kind: "audience", text: "Design it for someone who hates technology." },
  { kind: "audience", text: "Design it for a 10-year-old visiting campus." }
];

/** Pick a random spark that differs from the current one. `random` is injectable for tests. */
export function nextSpark(current?: Spark, random: () => number = Math.random): Spark {
  const pool = current ? sparks.filter((spark) => spark.text !== current.text) : sparks;
  return pool[Math.floor(random() * pool.length) % pool.length];
}
