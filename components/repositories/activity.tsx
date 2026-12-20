"use client";
import { Button } from "@/components/ui/button";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ArrowUpRight, GitPullRequest, RefreshCw, Webhook } from "lucide-react";
import type { Activity, workspaceActivity } from "@/lib/dal/activity";

const actions: Record<string, string> = {
  opened: "Opened",
  synchronize: "New commits",
  reopened: "Reopened",
  ready_for_review: "Ready for review",
};

function status(item: Activity) {
  if (item.review === "PENDING") {
    if (item.job === "QUEUED") return "Queued";
    if (item.job === "RUNNING") return "Checking PR";
    return "Pending review";
  }
  if (item.kind === "pull_request" && !item.review) return "No review";
  const state = item.review ?? item.delivery;
  return state ? state[0] + state.slice(1).toLowerCase() : "";
}

function ActivityItem({ item }: { item: Activity }) {
  const pr = item.kind === "pull_request";
  const Icon = pr ? GitPullRequest : Webhook;
  const label = pr
    ? actions[item.action ?? ""]
    : [item.kind, item.action].join(" ").replaceAll("_", " ");
  const timestamp = item.at.toISOString();
  return (
    <li className="activity-item">
      <Icon size={18} aria-hidden="true" />
      <div>
        {pr && item.number ? (
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={`https://github.com/${item.name}/pull/${item.number}`}
          >
            {item.name} #{item.number} <ArrowUpRight size={14} />
          </a>
        ) : (
          <strong>{item.name}</strong>
        )}
        {item.title && <p>{item.title}</p>}
        <div className="activity-meta">
          {label && <span>{label}</span>}
          {item.sha && <code>{item.sha.slice(0, 7)}</code>}
          <time dateTime={timestamp} title={timestamp}>
            {timestamp.slice(5, 10)} {timestamp.slice(11, 16)} UTC
          </time>
        </div>
        <span
          className="activity-state"
          data-state={item.review ?? item.delivery}
        >
          {status(item)}
        </span>
        {item.reviewId && (
          <a className="activity-diff" href={`/reviews/${item.reviewId}`}>
            View diff <ArrowUpRight size={14} />
          </a>
        )}
      </div>
    </li>
  );
}

export function RecentActivity({
  recent,
  pending,
}: Awaited<ReturnType<typeof workspaceActivity>>) {
  const [pendingOnly, setPendingOnly] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible")
        startRefresh(() => router.refresh());
    }, 60000);
    return () => clearInterval(timer);
  }, [router]);
  const items = pendingOnly ? pending : recent;
  return (
    <section className="nm-flat activity" aria-label="Recent activity">
      <div className="nm-between">
        <h2>Recent activity</h2>
        <Button
          variant="plain"
          aria-label="Refresh activity"
          className="nm-button nm-circle"
          disabled={refreshing}
          onClick={() => startRefresh(() => router.refresh())}
        >
          <RefreshCw
            size={16}
            className={refreshing ? "animate-spin" : undefined}
          />
        </Button>
      </div>
      <div
        className="activity-filters nm-inset"
        role="group"
        aria-label="Show activity"
      >
        <Button
          variant="plain"
          aria-pressed={!pendingOnly}
          onClick={() => setPendingOnly(false)}
        >
          All events
        </Button>
        <Button
          variant="plain"
          aria-pressed={pendingOnly}
          onClick={() => setPendingOnly(true)}
        >
          Pending ({pending.length})
        </Button>
      </div>
      {items.length ? (
        <ul className="activity-feed" key={String(pendingOnly)}>
          {items.map((item) => (
            <ActivityItem key={item.id} item={item} />
          ))}
        </ul>
      ) : (
        <p role="status">
          {pendingOnly ? "No pending reviews." : "No recent events."}
        </p>
      )}
    </section>
  );
}
