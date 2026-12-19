import "dotenv/config";
import { expect, test, vi } from "vitest";
import type { Prisma } from "../lib/generated/prisma/client";
import { getWorkspaceRepository, listWorkspaces, requireWorkspaceAccess } from "../lib/dal/workspaces";

vi.mock("server-only", () => ({}));

// Route DAL reads through the transaction that owns the uncommitted fixtures.
const scope = vi.hoisted(() => ({ tx: null as Prisma.TransactionClient | null }));
vi.mock("../lib/prisma", () => ({
  get prisma() { return scope.tx; },
}));

test("rejects missing and malformed identities before querying", async () => {
  await expect(listWorkspaces(null)).rejects.toMatchObject({ status: 401 });
  await expect(requireWorkspaceAccess({ userId: "" }, crypto.randomUUID()))
    .rejects.toMatchObject({ status: 401 });
});

test("scopes workspace roles and repository reads to current membership", async () => {
  const { prisma } = await vi.importActual<typeof import("../lib/prisma")>("../lib/prisma");
  const rollback = new Error("rollback fixtures");
  try {
    await prisma.$transaction(async (tx) => {
      scope.tx = tx;
      const user = await tx.user.create({
        data: { username: "test", externalId: crypto.randomUUID() },
      });
      const viewer = { userId: user.id };
      const workspace = () => tx.workspace.create({
        data: { name: "Test", slug: crypto.randomUUID() },
      });
      const first = await workspace();
      const second = await workspace();
      const key = { workspaceId: first.id, userId: user.id };
      await tx.membership.create({ data: key });
      const repo = await tx.repository.create({
        data: {
          accessible: true, name: "example", fullName: "team/example", defaultBranch: "main",
          githubRepositoryId: -BigInt("0x" + user.id.slice(0, 8)),
          installation: { create: { active: true, externalId: crypto.randomUUID(), workspaceId: first.id } },
        },
      });

      expect(await listWorkspaces(viewer)).toEqual([
        { workspace: { id: first.id, slug: first.slug, name: first.name }, role: "MEMBER" },
      ]);
      await expect(requireWorkspaceAccess(viewer, first.id, ["OWNER", "ADMIN"]))
        .rejects.toMatchObject({ status: 403 });
      await expect(requireWorkspaceAccess(viewer, second.id))
        .rejects.toMatchObject({ status: 404 });
      await expect(getWorkspaceRepository(viewer, first.id, repo.id))
        .resolves.toMatchObject({ id: repo.id });
      await tx.membership.create({ data: { workspaceId: second.id, userId: user.id, role: "OWNER" } });
      await expect(requireWorkspaceAccess(viewer, second.id, ["OWNER"]))
        .resolves.toMatchObject({ role: "OWNER" });
      await expect(getWorkspaceRepository(viewer, second.id, repo.id))
        .rejects.toMatchObject({ status: 404 });
      await tx.membership.delete({ where: { workspaceId_userId: key } });
      await expect(getWorkspaceRepository(viewer, first.id, repo.id))
        .rejects.toMatchObject({ status: 404 });
      throw rollback;
    });
    throw new Error("Expected a rollback");
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    scope.tx = null;
    await prisma.$disconnect();
  }
});
