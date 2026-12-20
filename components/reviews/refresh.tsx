"use client";
import { Button } from "@/components/ui/button";
import { useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export function ReviewRefresh({ active }: { active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  useEffect(() => {
    if (!active || pending) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") start(() => router.refresh());
    }, 20000);
    return () => clearInterval(timer);
  }, [active, pending, router]);
  return (
    <Button
      variant="plain"
      type="button"
      className="nm-button"
      disabled={pending}
      aria-label="Refresh reviews"
      onClick={() => start(() => router.refresh())}
    >
      <RefreshCw size={16} className={pending ? "animate-spin" : undefined} />
      <span aria-live="polite">
        {pending ? "Refreshing…" : active ? "Auto-refresh · 20s" : "Refresh"}
      </span>
    </Button>
  );
}
