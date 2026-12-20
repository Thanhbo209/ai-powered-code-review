"use client";
import { useState } from "react";
import {
  FileCode2,
  FileMinus2,
  Search,
  ChevronLeft,
  ChevronRight,
  Files,
  Layers,
  FileCheck2,
  FileX2,
} from "lucide-react";
import type { displayDiff } from "@/lib/dal/review-detail";

type Props = ReturnType<typeof displayDiff>;
type FileEntry = Props["files"][number];

export function DiffExplorer({ files, coverage: c }: Props) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [path, setPath] = useState("");
  const filtered = files.filter(
    (f) =>
      (filter === "all" || (filter === "skipped" ? !!f.reason : !f.reason)) &&
      [f.path, f.previous].some((p) =>
        p?.toLowerCase().includes(query.trim().toLowerCase()),
      ),
  );
  const active =
    filtered.find((f) => f.path === path) ??
    filtered.find((f) => !f.reason) ??
    filtered[0];
  const metrics = [
    { label: "Changed files", count: c.totalFiles, Icon: Files },
    { label: "Included", count: c.includedFiles, Icon: FileCheck2 },
    { label: "Skipped", count: c.skipped.length, Icon: FileX2 },
    { label: "Chunks", count: c.chunkCount, Icon: Layers },
  ];
  return (
    <>
      <section className="nm-flat diff-coverage">
        <div className="nm-between">
          <h2>Diff coverage</h2>
          <strong data-partial={c.partial}>
            {c.partial ? "Partial" : "Complete"} ·{" "}
            {c.totalFiles
              ? Math.round((100 * c.includedFiles) / c.totalFiles)
              : 0}
            %
          </strong>
        </div>
        <div className="diff-meter nm-inset">
          {[c.includedFiles, c.skipped.length, c.unlisted].map((count, i) => (
            <i key={i} style={{ flex: count }} />
          ))}
        </div>
        <div className="diff-metrics">
          {metrics.map(({ label, count, Icon }) => (
            <div key={label}>
              <Icon size={18} />
              <b>{count}</b>
              {label}
            </div>
          ))}
        </div>
        {c.unlisted > 0 && (
          <p>{c.unlisted} files were missing from GitHub’s file list.</p>
        )}
      </section>
      <div className="diff-grid">
        <aside className="nm-flat">
          <h2>Changed files</h2>
          <label className="nm-inset nm-row">
            <Search size={16} />
            <input
              aria-label="Search files"
              placeholder="Search files"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="diff-tabs">
            {["all", "included", "skipped"].map((value) => (
              <button
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {value}
              </button>
            ))}
          </div>
          <div className="diff-files">
            {filtered.map((f) => (
              <button
                key={f.path}
                aria-pressed={active === f}
                onClick={() => setPath(f.path)}
              >
                {f.reason ? <FileMinus2 size={16} /> : <FileCode2 size={16} />}
                <span>
                  {f.path}
                  <small>
                    {f.status} · <ins>+{f.additions}</ins>{" "}
                    <del>−{f.deletions}</del>
                    {f.reason && " · " + f.reason.replaceAll("-", " ")}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </aside>
        {active ? (
          <FileView key={active.path} file={active} />
        ) : (
          <p role="status" className="nm-inset diff-message">
            No matching files.
          </p>
        )}
      </div>
    </>
  );
}

function FileView({ file: f }: { file: FileEntry }) {
  const [index, setIndex] = useState(0);
  const part = f.parts[index];
  return (
    <section className="nm-flat diff-view">
      <h2>{f.path}</h2>
      {f.previous && <p>Previously {f.previous}</p>}
      <p>
        {f.status} · <ins>+{f.additions}</ins> <del>−{f.deletions}</del> ·{" "}
        {f.additions + f.deletions} changes
      </p>
      {f.sha && (
        <p>
          Blob SHA · <code>{f.sha}</code>
        </p>
      )}
      {f.reason && (
        <p className="diff-warning">
          Skipped · {f.reason.replaceAll("-", " ")}
        </p>
      )}
      {part && (
        <>
          {part.index > 0 && (
            <div className="nm-between diff-controls">
              <span>
                Chunk {part.index} · {part.bytes.toLocaleString("en-US")} bytes
              </span>
              <div className="nm-row">
                <button
                  className="nm-button"
                  aria-label="Previous chunk"
                  disabled={!index}
                  onClick={() => setIndex(index - 1)}
                >
                  <ChevronLeft size={16} />
                </button>
                {index + 1} / {f.parts.length}
                <button
                  className="nm-button"
                  aria-label="Next chunk"
                  disabled={index === f.parts.length - 1}
                  onClick={() => setIndex(index + 1)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
          <div
            key={index}
            className="nm-inset diff-code"
            tabIndex={0}
            role="region"
            aria-label="Unified diff"
          >
            <table>
              <thead>
                <tr>
                  <th>Old</th>
                  <th>New</th>
                  <th colSpan={2}>Changes</th>
                </tr>
              </thead>
              {part.hunks.map((h, i) => (
                <tbody key={i}>
                  <tr>
                    <th colSpan={4}>{h.header}</th>
                  </tr>
                  {h.lines.map((line, j) => (
                    <tr
                      key={j}
                      data-kind={line.kind}
                      title={
                        line.kind === "addition"
                          ? "RIGHT · " + line.newLine
                          : line.kind
                      }
                    >
                      <td>{line.oldLine}</td>
                      <td>{line.newLine}</td>
                      <td>
                        {line.kind === "addition"
                          ? "+"
                          : line.kind === "deletion"
                            ? "−"
                            : " "}
                      </td>
                      <td>{line.content}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </div>
          {part.index > 0 && (
            <p>
              Only added lines in the New column can receive review comments.
            </p>
          )}
        </>
      )}
    </section>
  );
}
