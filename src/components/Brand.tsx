import { Radio } from "lucide-react";

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <a className={`brand ${compact ? "brand--compact" : ""}`} href="/" aria-label="Impeccable Board home">
      <span className="brand__mark" aria-hidden="true"><Radio size={20} strokeWidth={2.4} /></span>
      <span>Impeccable Board</span>
    </a>
  );
}
