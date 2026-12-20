import "dotenv/config";
import { prisma } from "../lib/prisma";
import { dispatch, reviewQueue, reviewWorker } from "./queue";

const queue = reviewQueue();
const worker = reviewWorker();
const report = () => console.error("Review queue unavailable");
worker.on("error", report);
queue.on("error", report);
worker.on("failed", (job) => console.warn("PR detection failed", job?.id));
let stopping = false;
async function start() {
  while (!stopping) {
    try {
      await dispatch(queue);
    } catch {
      report();
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  await worker.close();
  await queue.close();
  await prisma.$disconnect();
}
process.once("SIGINT", () => {
  stopping = true;
});
process.once("SIGTERM", () => {
  stopping = true;
});
void start();
