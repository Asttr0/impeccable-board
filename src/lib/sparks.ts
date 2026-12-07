export type SparkKind = "what-if" | "constraint" | "flip" | "mashup" | "audience";

export interface Spark { kind: SparkKind; text: string }

export type SparkKinds = Record<SparkKind, { label: string; emoji: string }>;

export interface SparkDeck { kinds: SparkKinds; sparks: Spark[] }

/** The deck is served by the Java server (GET /api/sparks: public prompts, not notebook content). */
export async function loadSparks(fetcher: typeof fetch = fetch): Promise<SparkDeck> {
  const response = await fetcher("/api/sparks");
  if (!response.ok) throw new Error("Idea sparks could not be loaded.");
  const body = await response.json() as { kinds: Record<string, [string, string]>; sparks: Spark[] };
  const kinds = Object.fromEntries(Object.entries(body.kinds).map(([kind, [label, emoji]]) => [kind, { label, emoji }])) as SparkKinds;
  return { kinds, sparks: body.sparks.filter((spark) => spark.kind in kinds) };
}

/** Pick a random spark that differs from the current one. `random` is injectable for tests. */
export function nextSpark(pool: Spark[], current?: Spark, random: () => number = Math.random): Spark | null {
  const candidates = current ? pool.filter((spark) => spark.text !== current.text) : pool;
  if (!candidates.length) return null;
  return candidates[Math.floor(random() * candidates.length) % candidates.length];
}
