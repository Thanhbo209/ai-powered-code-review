# GitHub App setup

## Sign in locally first

Open [localhost:3000](http://localhost:3000) in development. When credentials are missing, **Register GitHub App** opens GitHub's personal GitHub App registration form. Give it a unique name. Verify the callback is `http://localhost:3000/api/auth/github/callback` and leave webhooks inactive until you have a public HTTPS endpoint.

After creation, copy **Client ID** and choose **Generate a new client secret** under the app's General settings. Put these values in your ignored `.env` file.

```dotenv
APP_URL=http://localhost:3000
GITHUB_CLIENT_ID=your_client_id
GITHUB_CLIENT_SECRET=your_client_secret
```

Use the client ID for OAuth. The numeric App ID is used separately for installations. Restart `pnpm dev` or run `docker compose up -d --no-deps --force-recreate app`. Refresh the homepage and choose **Continue with GitHub**. Use the same hostname in the browser and APP_URL.

## Enable installations and webhooks

Use a dedicated disposable repository and a separate development GitHub App. For webhooks, expose the development server through an HTTPS development URL you control. Use that same origin for APP_URL and in the browser so cookies survive the redirects.

1. Open your existing app under [GitHub Apps](https://github.com/settings/apps) and update the homepage to your HTTPS origin. Keep the app private for personal testing.
2. Set the authorization callback to `<APP_URL>/api/auth/github/callback`. Enable expiring user tokens. Leave OAuth during installation disabled. Sign-in and installation have separate callbacks.
3. Set the setup URL to `<APP_URL>/api/github/setup`. Start installations from the workspace button so the callback includes server-issued state.
4. Set the webhook URL to `<APP_URL>/api/github/webhook` and enable deliveries. Generate a long random webhook secret locally and use the same value in GitHub and the server environment.
5. Grant repository metadata read, contents read and pull requests read/write. Leave checks, administration and organization permissions disabled. GitHub sends installation and installation_repositories events automatically. See [GitHub's permission guide](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app).
6. Create a client secret and generate a private key. Set the GitHub variables listed in `.env.example` in your local ignored `.env`. GITHUB_APP_SLUG is the name after `github.com/apps/`. Store the PEM on one line with literal `\n` between lines. Never add NEXT_PUBLIC prefixes. Keep keys out of browser code, logs, model prompts and Git.
7. Run `node scripts/check-github.mjs` to verify app authentication and permissions. This check does not validate OAuth or webhook delivery. Restart the app after configuration changes and run the migrations.
8. Sign in, select a workspace and install on **Only select repositories**. Choose the disposable repository. Enable reviews and verify that a second workspace cannot access it. Remove access on GitHub, check the signed delivery in GitHub's delivery history, then confirm sync hides the repository and disables reviews.

Organization connections require the signed installation-created delivery from the same GitHub user who connects the workspace. If the delivery arrives after the setup callback, retry from the workspace. Local disconnect disables the integration but preserves its history. Uninstall the GitHub App in GitHub settings to withdraw GitHub's grant.

## Pull request detection

In GitHub App settings, open Permissions & events and subscribe to **Pull request**.
Enable webhooks with the existing HTTPS endpoint ending in `/api/github/webhook`,
use JSON and save the matching webhook secret. Check Recent deliveries with a
disposable repository. Open, synchronize, reopen or mark a non-draft PR ready
for review. Only accessible, enabled repositories in active installations qualify.
