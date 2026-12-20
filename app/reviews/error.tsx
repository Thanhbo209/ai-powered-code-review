"use client";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="m-auto p-8 nm-flat">
      <h2 role="alert">Unable to load reviews</h2>
      <p className="my-4">Check your GitHub connection and workspace access.</p>
      <div className="nm-row">
        <button className="nm-button" onClick={() => retry()}>
          Try again
        </button>
        <a href="/repositories">Repositories</a>
      </div>
    </main>
  );
}
