import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { prisma } from "@/lib/prisma";

type Props = { workspaceId: string; userId: string; repositoryIds: string[] };

export async function FailedJobs({
  workspaceId,
  userId,
  repositoryIds,
}: Props) {
  if (!repositoryIds.length) return null;
  const jobs = await prisma.review.findMany({
    where: {
      jobStatus: "FAILED",
      repositoryId: { in: repositoryIds },
      repository: {
        accessible: true,
        installation: {
          active: true,
          workspaceId,
          workspace: {
            memberships: { some: { userId, role: { in: ["OWNER", "ADMIN"] } } },
          },
        },
      },
    },
    select: {
      id: true,
      jobAttempts: true,
      headSha: true,
      repository: { select: { fullName: true } },
      pullRequest: { select: { number: true } },
    },
    orderBy: { updatedAt: "desc" },
    take: 20,
  });
  if (!jobs.length) return null;
  return (
    <Collapsible className="nm-flat mt-7 p-5">
      <CollapsibleTrigger className="cursor-pointer font-semibold">
        Failed PR checks
      </CollapsibleTrigger>
      <CollapsibleContent>
        <p className="mt-3">
          Up to 20 recent failures. Check the installation and GitHub access.
        </p>
        <ul>
          {jobs.map((job) => (
            <li key={job.id} className="mt-3 break-all">
              {job.repository.fullName} #{job.pullRequest.number} ·{" "}
              <code>{job.headSha.slice(0, 8)}</code> · {job.jobAttempts}{" "}
              attempts
            </li>
          ))}
        </ul>
      </CollapsibleContent>
    </Collapsible>
  );
}
