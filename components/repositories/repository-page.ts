type Repository = { fullName: string; reviewEnabled: boolean };
export const pageSize = 10;

export function repositoryPage<T extends Repository>(
  repos: T[],
  query: string,
  reviewStatus: string,
  requestedPage: number,
) {
  const term = query.trim().toLowerCase();
  const matches = repos.filter(
    (repo) =>
      (reviewStatus === "all" ||
        repo.reviewEnabled === (reviewStatus === "enabled")) &&
      repo.fullName.toLowerCase().includes(term),
  );
  const total = matches.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.max(1, Math.min(requestedPage, pages));
  const start = (page - 1) * pageSize;
  const visible = new Set(matches.slice(start, start + pageSize));
  return { visible, total, pages, page, start };
}
