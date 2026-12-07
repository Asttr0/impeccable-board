import { Plus, Shuffle, X } from "lucide-react";
import type { Spark, SparkKinds } from "../../lib/sparks";

export function SparkCard({ spark, kinds, onShuffle, onClose, onPin }: { spark: Spark; kinds: SparkKinds; onShuffle: () => void; onClose: () => void; onPin?: () => void }) {
  const kind = kinds[spark.kind];
  return (
    <section className="spark-card" aria-live="polite" aria-label="Idea spark">
      <span className="spark-card__tape" aria-hidden="true" />
      <header><span>{kind.emoji} {kind.label}</span><button onClick={onClose} aria-label="Close spark"><X size={16} /></button></header>
      <p>{spark.text}</p>
      <footer>
        <button onClick={onShuffle}><Shuffle size={15} /> Shake again</button>
        {onPin && <button onClick={onPin}><Plus size={15} /> Pin to board</button>}
      </footer>
    </section>
  );
}
