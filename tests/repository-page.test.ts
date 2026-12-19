import { expect, test } from "vitest";
import { repositoryPage } from "../components/repositories/repository-page";

const repos = Array.from({ length: 23 }, (_, i) => ({
  fullName: (i < 7 ? "one/" : "two/") + "repo-" + i,
  reviewEnabled: i % 2 === 0,
}));

test("pages ten repositories across accounts without skipping or repeating rows", () => {
  const pages = [1, 2, 3].map((page) => repositoryPage(repos, "", "all", page));
  expect(pages.map((p) => p.visible.size)).toEqual([10, 10, 3]);
  expect(pages.flatMap((p) => [...p.visible])).toEqual(repos);
});

test("filters before paging and clamps a page after results shrink", () => {
  const result = repositoryPage(repos, " TWO/ ", "enabled", 3);
  expect(result.page).toBe(1);
  expect([...result.visible]).toEqual(
    repos.filter((r) => r.fullName.startsWith("two/") && r.reviewEnabled),
  );
  expect(repositoryPage(repos, "", "off", 2).visible.size).toBe(1);
  expect(repositoryPage(repos, "absent", "all", 2).total).toBe(0);
});
