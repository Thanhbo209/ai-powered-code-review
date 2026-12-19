"use client";

export default function ErrorBoundary({
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  return (
    <main role="alert" className="mx-auto my-auto max-w-md p-8">
      <h1 className="text-2xl font-semibold">We couldn’t load this page</h1>
      <p className="my-4">
        Try again. If the problem continues, come back in a few minutes.
      </p>
      <button
        type="button"
        onClick={retry}
        className="rounded-md bg-foreground px-4 py-2 text-background"
      >
        Try again
      </button>
    </main>
  );
}
