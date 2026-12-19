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
          <div
            key={label}
            className={"metric nm-flat-hover " + tone}
            onPointerEnter={(event) => {
              if (
                !window.matchMedia("(prefers-reduced-motion: reduce)").matches
              )
                event.currentTarget.classList.add("metric-pop");
            }}
            onAnimationEnd={(event) => {
              if (event.animationName === "countShake")
                event.currentTarget.classList.remove("metric-pop");
            }}
          >
            <div className="nm-row">
              <span className="metric-icon nm-inset">
                <Icon size={24} />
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
    </section>
  );
}

export function ReviewCoverage({ repos }: { repos: Repo[] }) {
  const categories = [
    {
      label: "All repositories",
      Icon: BookMarked,
      items: repos,
      tone: "violet",
    },
    {
      label: "Private",
      Icon: LockKeyhole,
      items: repos.filter((r) => r.isPrivate),
      tone: "amber",
    },
    {
      label: "Public",
      Icon: Globe,
      items: repos.filter((r) => !r.isPrivate),
      tone: "blue",
    },
  ];
  return (
    <section className="nm-flat coverage" aria-label="Review coverage">
      <h2>Review coverage</h2>
      {categories.map(({ label, Icon, items, tone }, index) => {
        const enabled = items.filter((r) => r.reviewEnabled).length;
        const value = items.length
          ? Math.round((100 * enabled) / items.length)
          : 0;
        return (
          <div
            key={label}
            className={"coverage-item slide-bounce " + tone}
            style={{ animationDelay: index * 90 + "ms" }}
          >
            <div className="nm-between">
              <span className="nm-row">
                <Icon size={17} />
                {label}
              </span>
              <b>{items.length ? value + "%" : "—"}</b>
            </div>
            {items.length > 0 && (
              <Progress label={label + " review coverage"} value={value} />
            )}
            <p>
              {items.length
                ? enabled + " of " + items.length + " enabled"
                : "No repositories"}
            </p>
          </div>
        );
      })}
    </section>
  );
}
