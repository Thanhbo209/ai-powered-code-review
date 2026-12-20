type Row = {
  status: string;
  jobStatus: string | null;
  requestedAt: Date | null;
  createdAt: Date;
  completedAt: Date | null;
  updatedAt: Date;
};
export function reviewState(row: Row) {
  return row.status === "PENDING" &&
    (row.jobStatus === "QUEUED" || row.jobStatus === "RUNNING")
    ? row.jobStatus
    : row.status;
}
export function elapsed(row: Row) {
  const start = row.requestedAt ?? row.createdAt;
  const stop =
    row.completedAt ??
    (["QUEUED", "RUNNING", "PROCESSING"].includes(reviewState(row))
      ? new Date()
      : row.updatedAt);
  const seconds = Math.max(
    0,
    Math.floor((stop.getTime() - start.getTime()) / 1000),
  );
  return seconds < 60
    ? seconds + "s"
    : Math.floor(seconds / 60) + "m " + (seconds % 60) + "s";
}
export function fileLink(
  repo: string,
  head: string,
  path: string,
  start: number | null,
  end: number | null,
) {
  return (
    "https://github.com/" +
    repo +
    "/blob/" +
    encodeURIComponent(head) +
    "/" +
    path.split("/").map(encodeURIComponent).join("/") +
    (start ? "#L" + start + (end && end > start ? "-L" + end : "") : "")
  );
}
