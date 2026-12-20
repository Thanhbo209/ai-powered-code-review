"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CodeHunk, languageFor } from "./code-hunk";
import { WrapText, Maximize2, Minimize2 } from "lucide-react";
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
  const [wrap, setWrap] = useState(false);
  const [focus, setFocus] = useState(false);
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
      <div id="files" className="diff-grid" data-focus={focus && !!active}>
        <aside className="nm-flat">
          <div className="nm-between">
            <h2>Changed files</h2>
            <span className="activity-state">
              {filtered.length} / {files.length}
            </span>
          </div>
          <label className="nm-inset nm-row">
            <Search size={16} />
            <Input
              className="border-0 shadow-none bg-transparent dark:bg-transparent px-0 focus-visible:ring-0"
              aria-label="Search files"
              placeholder="Search files"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="diff-tabs">
            {["all", "included", "skipped"].map((value) => (
              <Button
                variant="plain"
                key={value}
                aria-pressed={filter === value}
                onClick={() => setFilter(value)}
              >
                {value}
              </Button>
            ))}
          </div>
          <div className="diff-files">
            {filtered.map((f) => (
              <Button
                variant="plain"
                key={f.path}
                aria-pressed={active === f}
                onClick={() => setPath(f.path)}
              >
                {f.reason ? <FileMinus2 size={16} /> : <FileCode2 size={16} />}
                <span>
                  <b>{f.path.split("/").at(-1)}</b>
                  {f.path.includes("/") && (
                    <small>{f.path.slice(0, f.path.lastIndexOf("/"))}/</small>
                  )}
                  <small>
                    {f.status} · <ins>+{f.additions}</ins>{" "}
                    <del>−{f.deletions}</del>
                    {f.reason && " · " + f.reason.replaceAll("-", " ")}
                  </small>
                </span>
              </Button>
            ))}
          </div>
        </aside>
        {active ? (
          <FileView
            key={active.path}
            file={active}
            wrap={wrap}
            focus={focus}
            toggleWrap={() => setWrap(!wrap)}
            toggleFocus={() => setFocus(!focus)}
          />
        ) : (
          <p role="status" className="nm-inset diff-message">
            No matching files.
          </p>
        )}
      </div>
    </>
  );
}

function FileView({
  file: f,
  wrap,
  focus,
  toggleWrap,
  toggleFocus,
}: {
  file: FileEntry;
  wrap: boolean;
  focus: boolean;
  toggleWrap: () => void;
  toggleFocus: () => void;
}) {
  const [index, setIndex] = useState(0);
  const part = f.parts[index];
  return (
    <section className="nm-flat diff-view">
      <div className="nm-between file-toolbar">
        <h2>{f.path}</h2>
        <div className="nm-row">
          {part && (
            <Button
              variant="plain"
              className="nm-button"
              aria-pressed={wrap}
              onClick={toggleWrap}
            >
              <WrapText size={16} />
              Wrap
            </Button>
          )}
          <Button
            variant="plain"
            className="nm-button"
            aria-pressed={focus}
            onClick={toggleFocus}
          >
            {focus ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            {focus ? "Show files" : "Focus"}
          </Button>
        </div>
      </div>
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
                <Button
                  variant="plain"
                  className="nm-button"
                  aria-label="Previous chunk"
                  disabled={!index}
                  onClick={() => setIndex(index - 1)}
                >
                  <ChevronLeft size={16} />
                </Button>
                {index + 1} / {f.parts.length}
                <Button
                  variant="plain"
                  className="nm-button"
                  aria-label="Next chunk"
                  disabled={index === f.parts.length - 1}
                  onClick={() => setIndex(index + 1)}
                >
                  <ChevronRight size={16} />
                </Button>
              </div>
            </div>
          )}
          <div
            key={index}
            className="diff-code"
            data-wrap={wrap}
            tabIndex={0}
            role="region"
            aria-label="Unified diff"
          >
            <table>
              <thead>
                <tr>
                  <th>Old</th>
                  <th>New</th>
                  <th colSpan={2}>
                    Changes · {languageFor(f.path).toUpperCase()}
                  </th>
                </tr>
              </thead>
              {part.hunks.map((h, i) => (
                <CodeHunk key={i} h={h} />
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
