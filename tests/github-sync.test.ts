import "dotenv/config";
import { expect, test, vi } from "vitest";
import type { Prisma } from "../lib/generated/prisma/client";
import { connectInstallation, syncInstallation } from "../lib/github/installations";
import { repositoryDashboard, toggleReview } from "../lib/github/repositories";
import { processDelivery } from "../lib/github/webhooks";
import { claimPendingReview } from "../lib/dal/reviews";
import { getWorkspaceRepository } from "../lib/dal/workspaces";
import { workspaceActivity } from "../lib/dal/activity";
import { reviewDetail } from "../lib/dal/review-detail";
import {history,requestReview} from "../lib/dal/review-history";
import { fetchSnapshot } from "../lib/github/pull-requests";
vi.mock("../lib/github/pull-requests", () => ({ fetchSnapshot: vi.fn() }));

vi.mock("server-only", () => ({}));
const state = vi.hoisted(() => ({
  tx: null as Prisma.TransactionClient | null,
  snapshot: vi.fn(), userLinks: vi.fn(), ids: vi.fn(),current:vi.fn(),
}));
vi.mock("../lib/github/client", () => ({
  isCurrentPull:state.current,
  installationSnapshot: state.snapshot, userInstallations: state.userLinks,
  userRepositoryIds: state.ids, isGone: (e: { status: number }) => e.status === 404,
}));
vi.mock("../lib/prisma", () => ({
  get prisma() {
    return new Proxy(state.tx!, {
      get: (target, key) => key === "$transaction"
        ? (fn: (tx: Prisma.TransactionClient) => unknown) => fn(target)
        : Reflect.get(target, key),
    });
  },
}));

test("links verified accounts, isolates workspaces and fails closed on revoked grants", async () => {
  const { prisma } = await vi.importActual<typeof import("../lib/prisma")>("../lib/prisma");
  const rollback = new Error("rollback");
  try {
    await prisma.$transaction(async tx => {
      state.tx = tx;
      const user = await tx.user.create({ data: { username: "tester", externalId: crypto.randomUUID() } });
      const session = { userId: user.id, githubId: "72", token: "test" };
      const workspace = () => tx.workspace.create({ data: {
        slug: crypto.randomUUID(), name: "test",
        memberships: { create: { userId: user.id, role: "OWNER" } },
      } });
      const a = await workspace();
      const b = await workspace();
      const externalId = String(parseInt(a.id.slice(0, 8), 16));
      const githubRepositoryId = BigInt(externalId) + BigInt(900000000000);
      const account = { accountId: "72", type: "User", login: "tester" };
      const snapshot = { ...account, repositories: [{
        githubRepositoryId, name: "repo", fullName: "tester/repo", defaultBranch: "main", isPrivate: true,
      }] };
      state.userLinks.mockResolvedValue([{ id: Number(externalId), account: { id: 72, login: "tester" } }]);
      state.snapshot.mockResolvedValueOnce({ ...snapshot, accountId: "999" }).mockResolvedValue(snapshot);
      await expect(connectInstallation(session, a.id, externalId)).rejects.toMatchObject({ status: 403 });
      await connectInstallation(session, a.id, externalId);
      await expect(connectInstallation(session, b.id, externalId)).rejects.toMatchObject({ status: 403 });
      const repo = await tx.repository.findUniqueOrThrow({ where: { githubRepositoryId } });
      expect(repo.reviewEnabled).toBe(false);
      await expect(getWorkspaceRepository(session, b.id, repo.id)).rejects.toMatchObject({ status: 404 });
      state.ids.mockResolvedValue([]);
      expect((await repositoryDashboard(session, a.id)).groups[0].repositories).toHaveLength(0);
      await expect(toggleReview(session, a.id, repo.id, true)).rejects.toMatchObject({ status: 403 });
      state.ids.mockResolvedValue([githubRepositoryId]);
      await expect(toggleReview(session, b.id, repo.id, true)).rejects.toMatchObject({ status: 404 });
      await toggleReview(session, a.id, repo.id, true);
      expect((await repositoryDashboard(session, a.id)).groups[0].repositories[0].reviewEnabled).toBe(true);
      const pr = await tx.pullRequest.create({ data: {
        githubPullRequestId: githubRepositoryId, number: 1, title: "test", repositoryId: repo.id,
        headSha: "abc", baseSha: "def",
      } });
      const queued = await tx.review.create({ data: {
        repositoryId: repo.id, pullRequestId: pr.id, headSha: pr.headSha, configurationRevision: 1,
      } });
      const event = { installation: { id: Number(externalId) }, sender: { id: 72 } };
      await tx.webhookEvent.create({data:{
        deliveryId: crypto.randomUUID(),eventType:"pull_request",action:"opened",status:"PROCESSED",
        payload:{...event,repository:{id:Number(githubRepositoryId)},pull_request:{id:Number(githubRepositoryId),head:{sha:pr.headSha}}},
      }});
      const activity = () => workspaceActivity(user.id, a.id, [repo.id]);
      expect(await activity()).toMatchObject({
        recent: [{reviewId:queued.id,action:"opened",number:1,review:"PENDING"}],
        pending: [{reviewId:queued.id,number:1,review:"PENDING"}],
      });
      expect(await workspaceActivity(user.id,b.id,[repo.id])).toEqual({recent:[],pending:[]});
      expect(await workspaceActivity(user.id,a.id,[])).toEqual({recent:[],pending:[]});
      expect(await reviewDetail({...session,userId:crypto.randomUUID()},queued.id)).toBeNull();
      state.ids.mockResolvedValueOnce([]);
      expect(await reviewDetail(session,queued.id)).toBeNull();
      expect(fetchSnapshot).not.toHaveBeenCalled();
      vi.mocked(fetchSnapshot).mockResolvedValueOnce({
        baseSha:pr.baseSha,headSha:pr.headSha,totalFiles:2,files:[
          {filename:"src/main.ts",status:"added",additions:1,deletions:0,patch:"@@ -0,0 +1 @@\n+hello"},
          {filename:"yarn.lock",status:"added",additions:1,deletions:0,patch:"@@ -0,0 +1 @@\n+excluded-content"},
        ],
      });
      const detail = await reviewDetail(session,queued.id);
      expect(detail?.diff?.coverage).toMatchObject({partial:true,includedFiles:1});
      expect(JSON.stringify(detail)).not.toContain("excluded-content");
      expect(detail?.changeSummary?.totalFiles).toBe(2);
      await tx.review.update({where:{id:queued.id},data:{status:"COMPLETED",jobStatus:"COMPLETED",findings:{create:[
        {category:"null-handling",severity:"HIGH",filePath:"src/main.ts",startLine:1,title:"null",description:"null reference"},
        {category:"resource-leak",severity:"LOW",filePath:"src/main.ts",startLine:2,title:"leak",description:"leak"},
      ]}}});
      expect((await history(session,a.id,{status:"COMPLETED",severity:"HIGH",category:"null-handling"})).rows).toHaveLength(1);
      expect((await history(session,a.id,{severity:"HIGH",category:"resource-leak"})).rows).toHaveLength(0);
      expect((await history(session,b.id,{})).rows).toHaveLength(0);
      state.ids.mockResolvedValueOnce([]);
      expect(await requestReview(session,queued.id)).toBe(false);
      const membership={workspaceId:a.id,userId:user.id};
      await tx.membership.updateMany({where:membership,data:{role:"MEMBER"}});
      expect(await requestReview(session,queued.id)).toBe(false);
      expect(state.current).not.toHaveBeenCalled();
      await tx.membership.updateMany({where:membership,data:{role:"OWNER"}});
      state.current.mockResolvedValueOnce(false).mockResolvedValue(true);
      expect(await requestReview(session,queued.id)).toBe(false);
      expect(await requestReview(session,queued.id)).toBe(true);
      expect(await requestReview(session,queued.id)).toBe(false);
      expect((await history(session,a.id,{status:"QUEUED"})).rows).toHaveLength(1);
      await tx.review.update({where:{id:queued.id},data:{jobStatus:null}});
      const removal = { ...event, action: "removed", repositories_removed: [{ id: Number(githubRepositoryId) }] };
      const deliveryId = crypto.randomUUID();
      const deliver = () => processDelivery(deliveryId, "installation_repositories", removal);
      expect(await (await deliver()).json()).toEqual({ status: "processed" });
      expect(await (await deliver()).json()).toEqual({ status: "duplicate" });
      expect(await activity()).toEqual({recent:[],pending:[]});
      expect(await reviewDetail(session,queued.id)).toBeNull();
      expect(await claimPendingReview(queued.id)).toBe(false);
      await processDelivery(crypto.randomUUID(), "installation_repositories", { ...event, action: "added" });
      expect(await claimPendingReview(queued.id)).toBe(false);
      await toggleReview(session, a.id, repo.id, true);
      expect(await claimPendingReview(queued.id)).toBe(true);
      expect((await activity()).pending).toHaveLength(0);
      expect(await claimPendingReview(queued.id)).toBe(false);
      await processDelivery(crypto.randomUUID(), "installation", { ...event, action: "suspend" });
      await expect(getWorkspaceRepository(session, a.id, repo.id)).rejects.toMatchObject({ status: 404 });
      await connectInstallation(session, a.id, externalId);
      state.snapshot.mockResolvedValueOnce({ ...account, repositories: [] });
      await syncInstallation(externalId);
      await expect(getWorkspaceRepository(session, a.id, repo.id)).rejects.toMatchObject({ status: 404 });
      await syncInstallation(externalId);
      expect((await getWorkspaceRepository(session, a.id, repo.id)).reviewEnabled).toBe(false);
      state.snapshot.mockRejectedValueOnce({ status: 404 });
      await syncInstallation(externalId);
      expect(await tx.installation.findUnique({ where: { externalId } })).toMatchObject({ active: false });
      await expect(getWorkspaceRepository(session, a.id, repo.id)).rejects.toMatchObject({ status: 404 });
      throw rollback;
    });
  } catch (error) {
    if (error !== rollback) throw error;
  } finally {
    state.tx = null;
    await prisma.$disconnect();
  }
});
