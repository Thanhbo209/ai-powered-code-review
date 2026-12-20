import "dotenv/config";
import { Octokit } from "@octokit/rest";
import { createAppAuth } from "@octokit/auth-app";

const required = ["APP_URL", "GITHUB_APP_ID", "GITHUB_APP_SLUG", "GITHUB_CLIENT_ID",
  "GITHUB_CLIENT_SECRET", "GITHUB_PRIVATE_KEY", "GITHUB_WEBHOOK_SECRET"];
const missing = required.filter(key => !process.env[key]);
if (missing.length) {
  console.error("Missing settings", missing.join(", "));
  process.exit(1);
}

try {
  const app = new Octokit({
    authStrategy: createAppAuth,
    auth: {
      appId: process.env.GITHUB_APP_ID,
      privateKey: process.env.GITHUB_PRIVATE_KEY.replaceAll("\\n", "\n"),
    },
    log: { debug() {}, info() {}, warn() {}, error() {} },
  });
  const { data } = await app.apps.getAuthenticated();
  console.log("Pull request event subscription:", data.events?.includes("pull_request") ? "enabled" : "missing");
  if (data?.slug !== process.env.GITHUB_APP_SLUG || String(data?.id) !== process.env.GITHUB_APP_ID) {
    throw new Error();
  }
  const expected = { contents: "read", metadata: "read", pull_requests: "write" };
  const permissions = data.permissions ?? {};
  if (Object.entries(expected).some(([k,v]) => permissions[k] !== v) ||
      Object.keys(permissions).some(k => !(k in expected))) {
    console.error("Review GitHub App permissions against docs/github-app.md");
    process.exitCode = 1;
  } else {
    console.log("GitHub App identity, private key and repository permissions verified.");
  }
} catch {
  console.error("GitHub App verification failed. Check the ID, slug, private key and network.");
  process.exitCode = 1;
}
