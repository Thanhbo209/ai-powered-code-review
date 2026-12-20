"use client";
import { Button } from "@/components/ui/button";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";

export function ThemeToggle() {
  return (
    <Button
      variant="plain"
      type="button"
      className="nm-button nm-circle theme-toggle"
      aria-label="Toggle color theme"
      onClick={() => {
        const dark = document.documentElement.classList.toggle("dark");
        try {
          localStorage.setItem("review-theme", dark ? "dark" : "light");
        } catch {}
      }}
    >
      <Moon size={19} />
      <Sun size={19} />
    </Button>
  );
}

export function ButtonEffects() {
  useEffect(() => {
    function ripple(event: MouseEvent) {
      const button =
        event.target instanceof Element && event.target.closest(".nm-button");
      if (!button || matchMedia("(prefers-reduced-motion: reduce)").matches)
        return;
      const box = button.getBoundingClientRect();
      const size = Math.max(box.width, box.height);
      const wave = document.createElement("span");
      wave.className = "nm-ripple";
      wave.setAttribute("aria-hidden", "true");
      Object.assign(wave.style, {
        width: size + "px",
        height: size + "px",
        left:
          (event.detail ? event.clientX - box.left : box.width / 2) -
          size / 2 +
          "px",
        top:
          (event.detail ? event.clientY - box.top : box.height / 2) -
          size / 2 +
          "px",
      });
      button.append(wave);
      wave.onanimationend = () => wave.remove();
      setTimeout(() => wave.remove(), 800);
    }
    document.addEventListener("click", ripple, true);
    return () => document.removeEventListener("click", ripple, true);
  }, []);
  return null;
}

export function Counter({ value }: { value: number }) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    const start = performance.now();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame: number;
    function tick(now: number) {
      const t = reduced ? 1 : Math.min(1, Math.max(0, now - start) / 850);
      setCount(Math.round(value * (1 - (1 - t) ** 3)));
      if (t < 1) frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  return <strong className="nm-count">{count}</strong>;
}

export function Progress({ label, value }: { label: string; value: number }) {
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      className="progress-track nm-inset"
    >
      <div className="progress-fill" style={{ width: value + "%" }} />
    </div>
  );
}
