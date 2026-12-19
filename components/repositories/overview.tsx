import {
  BookMarked,
  ShieldCheck,
  LockKeyhole,
  Globe,
  ArrowUpRight,
} from "lucide-react";
import { Counter, Progress } from "@/components/neumorphic";

type Repo = { isPrivate: boolean; reviewEnabled: boolean };

export function Overview({ repos }: { repos: Repo[] }) {
  const total = repos.length;
  const enabled = repos.filter((r) => r.reviewEnabled).length;
  const privateCount = repos.filter((r) => r.isPrivate).length;
  const percent = (n: number) => (total ? Math.round((n * 100) / total) : 0);
  const metrics = [
    { label: "Repositories", Icon: BookMarked, value: total, tone: "violet" },
    {
      label: "Reviews enabled",
      Icon: ShieldCheck,
      value: enabled,
      tone: "green",
    },
    { label: "Private", Icon: LockKeyhole, value: privateCount, tone: "amber" },
    { label: "Public", Icon: Globe, value: total - privateCount, tone: "blue" },
  ];
  return (
    <section aria-label="Workspace overview">
      <div className="metrics">
        {metrics.map(({ label, Icon, value, tone }) => (
          <div key={label} className={"metric nm-flat-hover " + tone}>
            <div className="nm-row">
              <span className="metric-icon nm-inset">
                <Icon size={21} />
              </span>
              {label}
            </div>
            <div className="nm-between">
              <Counter value={value} />
              <span className="trend" title="Share of accessible repositories">
                {percent(value)}% <ArrowUpRight size={15} aria-hidden="true" />
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="coverage">
        <div className="nm-between">
          <h2>Review coverage</h2>
          <span>
            {enabled} of {total} repositories <b>{percent(enabled)}%</b>
          </span>
        </div>
        <Progress value={percent(enabled)} />
      </div>
    </section>
  );
}
