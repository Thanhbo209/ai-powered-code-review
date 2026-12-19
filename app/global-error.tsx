"use client";

import ErrorBoundary from "@/components/error-boundary";
import "@/styles/globals.css";

export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen">
        <ErrorBoundary {...props} />
      </body>
    </html>
  );
}
