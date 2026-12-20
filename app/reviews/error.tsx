"use client";
import { Button } from "@/components/ui/button";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="m-auto p-8 nm-flat">
      <h2 role="alert">Unable to load reviews</h2>
      <p className="my-4">Check your GitHub connection and workspace access.</p>
      <div className="nm-row">
        <Button variant="plain" className="nm-button" onClick={() => retry()}>
          Try again
        </Button>
        <a href="/repositories">Repositories</a>
      </div>
    </main>
  );
}
