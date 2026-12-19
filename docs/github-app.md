# GitHub App setup

Use a dedicated disposable repository and a separate development GitHub App. For webhooks, expose the development server through an HTTPS development URL you control. Use that same origin for APP_URL and in the browser so cookies survive the redirects.

1. Open [GitHub App registration](https://github.com/settings/apps/new) under the account that will own the app. Choose a unique name and use your origin as the homepage. Keep the app private for personal testing.
2. Set the authorization callback to `<APP_URL>/api/auth/github/callback`. Enable expiring user tokens. Leave OAuth during installation disabled. Sign-in and installation have separate callbacks.
3. Set the setup URL to `<APP_URL>/api/github/setup`. Start installations from the workspace button so the callback includes server-issued state.
4. Set the webhook URL to `<APP_URL>/api/github/webhook` and enable deliveries. Generate a long random webhook secret locally and use the same value in GitHub and the server environment.
5. Grant repository metadata read, contents read and pull requests read/write. Leave checks, administration and organization permissions disabled. GitHub sends installation and installation_repositories events automatically. See [GitHub's permission guide](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/choosing-permissions-for-a-github-app).
6. Create a client secret and generate a private key. Set the GitHub variables listed in `.env.example` in your local ignored `.env`. GITHUB_APP_SLUG is the name after `github.com/apps/`. Store the PEM on one line with literal `\n` between lines. Never add NEXT_PUBLIC prefixes. Keep keys out of browser code, logs, model prompts and Git.
7. Run `node scripts/check-github.mjs` to verify app authentication and permissions. This check does not validate OAuth or webhook delivery. Restart the app after configuration changes and run the migrations.
8. Sign in, select a workspace and install on **Only select repositories**. Choose the disposable repository. Enable reviews and verify that a second workspace cannot access it. Remove access on GitHub, check the signed delivery in GitHub's delivery history, then confirm sync hides the repository and disables reviews.

Organization connections require the signed installation-created delivery from the same GitHub user who connects the workspace. If the delivery arrives after the setup callback, retry from the workspace. Local disconnect disables the integration but preserves its history. Uninstall the GitHub App in GitHub settings to withdraw GitHub's grant.
