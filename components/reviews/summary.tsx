import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import type { ChangeSummary } from "@/lib/review-engine/summary";
import { FlaskConical, ShieldQuestion, GitCompare } from "lucide-react";

export function SummaryPanel({ summary: s }: { summary: ChangeSummary }) {
  const { added, removed, renamed, modified } = s.counts;
  return (
    <section className="nm-flat review-summary">
      <div className="nm-between">
        <h2 className="nm-row">
          <GitCompare size={19} />
          Observed changes
        </h2>
        <div className="nm-row">
          <b>{s.totalFiles} files</b>
          {s.additions !== null && <ins>+{s.additions}</ins>}
          {s.deletions !== null && <del>−{s.deletions}</del>}
        </div>
      </div>
      <p>
        <strong>PR intent</strong> · {s.intent}
      </p>
      <p>
        {added} added · {modified} modified · {removed} removed · {renamed}{" "}
        renamed{s.unlisted > 0 && " · " + s.unlisted + " unlisted"}
      </p>
      <div className="subsystems">
        {s.components.map((c) => (
          <div key={c.name} className="nm-inset">
            <strong>{c.name}</strong>
            <span>
              {c.files} {c.files === 1 ? "file" : "files"} ·{" "}
              <ins>+{c.additions}</ins> <del>−{c.deletions}</del>
            </span>
          </div>
        ))}
      </div>
      <ul>
        {s.behavior.map((line, i) => (
          <li key={i}>{line}</li>
        ))}
      </ul>
      <div className="review-notes">
        <div>
          <h3 className="nm-row">
            <ShieldQuestion size={17} />
            Inferred risks
          </h3>
          <ul>
            {s.risks.length ? (
              s.risks.map((r) => <li key={r}>{r}</li>)
            ) : (
              <li>No subsystem-specific risks inferred.</li>
            )}
          </ul>
        </div>
        <div>
          <h3 className="nm-row">
            <FlaskConical size={17} />
            Suggested tests
          </h3>
          <ul>
            {s.tests.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
      {s.limitations.length > 0 && (
        <p className="diff-warning">{s.limitations.join(" ")}</p>
      )}
      {s.exclusions.length > 0 && (
        <Collapsible>
          <CollapsibleTrigger>
            Review exclusions ({s.exclusions.length})
          </CollapsibleTrigger>
          <CollapsibleContent>
            {s.exclusions.map((e, i) => (
              <p key={i}>
                {e.path} · {e.reason.replaceAll("-", " ")}
              </p>
            ))}
          </CollapsibleContent>
        </Collapsible>
      )}
    </section>
  );
}
