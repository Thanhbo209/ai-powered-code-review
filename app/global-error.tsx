"use client";

import ErrorBoundary from "./error";
import "./globals.css";

export default function GlobalError(props: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body className="flex min-h-screen">
        <ErrorBoundary {...props} />
      </body>
    </html>
  );
}
