interface VersionedElement {
  id: string;
  version?: number;
  versionNonce?: number;
  isDeleted?: boolean;
  [key: string]: unknown;
}

function wins(incoming: VersionedElement, existing?: VersionedElement): boolean {
  if (!existing) return true;
  const incomingVersion = incoming.version ?? 0;
  const existingVersion = existing.version ?? 0;
  if (incomingVersion !== existingVersion) return incomingVersion > existingVersion;
  return (incoming.versionNonce ?? 0) > (existing.versionNonce ?? 0);
}

export function reconcileElements(current: readonly VersionedElement[], patch: readonly VersionedElement[]): VersionedElement[] {
  const byId = new Map(current.map((element) => [element.id, element]));
  for (const incoming of patch) {
    if (wins(incoming, byId.get(incoming.id))) byId.set(incoming.id, incoming);
  }
  const order = new Map(current.map((element, index) => [element.id, index]));
  return [...byId.values()].sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER));
}

export function changedElements(previous: Map<string, string>, current: readonly VersionedElement[]): VersionedElement[] {
  const changed: VersionedElement[] = [];
  for (const element of current) {
    const signature = `${element.version ?? 0}:${element.versionNonce ?? 0}:${Boolean(element.isDeleted)}`;
    if (previous.get(element.id) !== signature) changed.push(element);
    previous.set(element.id, signature);
  }
  return changed;
}
