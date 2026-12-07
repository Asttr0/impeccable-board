// Canvas templates are built by the Java server (TemplateCatalog, GET /api/templates).
// They are public layouts laid out from (0, 0). Here we only place a copy on the board:
// shift it, give each id a fresh suffix, and put in the topic, which the server never sees.

export type TemplateId = string;

export interface CanvasTemplate { id: TemplateId; name: string; description: string; emoji: string }

type Skeleton = Record<string, any>;

export const TOPIC_PLACEHOLDER = "{{topic}}";

export async function loadTemplates(fetcher: typeof fetch = fetch): Promise<CanvasTemplate[]> {
  const response = await fetcher("/api/templates");
  if (!response.ok) throw new Error("Templates could not be loaded.");
  return await response.json() as CanvasTemplate[];
}

export async function fetchTemplate(id: TemplateId, fetcher: typeof fetch = fetch): Promise<Skeleton[]> {
  const response = await fetcher(`/api/templates/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error("That template could not be loaded.");
  return await response.json() as Skeleton[];
}

/** A placed copy of a template: moved to (x, y), unique ids, topic filled in. */
export function instantiateTemplate(skeletons: Skeleton[], x: number, y: number, topic = "", suffix = Math.random().toString(36).slice(2, 8)): Skeleton[] {
  const rename = (id: string) => `${id}-${suffix}`;
  const label = topic.trim().slice(0, 80) || "Our topic";
  return skeletons.map((source) => {
    const element: Skeleton = structuredClone(source);
    element.id = rename(String(element.id));
    element.x += x;
    element.y += y;
    if (Array.isArray(element.children)) element.children = element.children.map((child: string) => rename(child));
    if (element.label?.text === TOPIC_PLACEHOLDER) element.label.text = label;
    return element;
  });
}
