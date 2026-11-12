---
description: "Oshi Market development, tests, bank transfer beta preparation, phone verification, trader suspensions, availability checks, and Cloudflare deployment with incremental database readiness checks."
---

This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `src/app/page.tsx`. The page auto-updates as you edit the file.

This project uses `next/font` to load Noto Sans KR.

## Mew command buttons

Open this project in Mew and click **▶** in the project header (or press **Alt+R**).
The buttons in [`.mew/cmd-button.json`](.mew/cmd-button.json) run from the project root:

| Button | Command |
| --- | --- |
| 개발 서버 | `npm run dev` |
| 빌드 | `npm run build` |
| 린트 | `npm run lint` |
| Workers 배포 | `npm run deploy` |

The development server keeps running until stopped. Build, lint, and deployment sessions
keep their output available through the terminal icon. **Workers 배포** builds the app
with OpenNext and deploys it to Cloudflare Workers using the existing project configuration
and Cloudflare credentials. The other buttons run locally.
Validate the button configuration with `node --test tests/mew-command-buttons.test.mjs`.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Tests

```bash
npm audit --audit-level=high
npx tsc --noEmit
npm run lint
npm test
npm run test:db
npx playwright install chromium
npm run test:ui
```

Database tests require Docker and use an isolated, disposable `postgres:17-alpine`
container with no published ports. They load the existing claims migration and the
new admin migration against a minimal Supabase auth/order fixture. They do not connect
to the production database. UI tests start Next.js and a local Supabase fixture on
ports 45432 and 45433; both ports must be free. Browser tests cover mobile and desktop.
For an existing Chromium installation, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE` to its path.

High and critical dependency advisories block the workflow's check job and deployment.
See [security maintenance](docs/SECURITY.md) for scoped dependency overrides, remaining
development-tool advisories, and server request body limits. A passing audit is not a
complete application security review.

## Deploy on Cloudflare Workers

The [workflow](.github/workflows/deploy.yml) checks types, lint, configuration tests,
Postgres tests, and browser tests. A push to `main` or a manual run on `main` deploys
only after checks pass. Pull requests run checks without deploying. Deployments use
Node.js 22 on Ubuntu 24.04 and the existing `npm run deploy` OpenNext build/deploy script.
The runner image is pinned because Playwright 1.56.1 does not support Ubuntu 26.04.

Before the first deployment:

1. Apply [037_admin_claims.sql](supabase/037_admin_claims.sql) through Supabase SQL
   Editor after the existing migrations. This adds the admin-only claim queue,
   decisions, and audit history. The workflow prepares only its explicitly listed
   incremental migrations; it does not provision the complete baseline schema.
2. Open **Settings → Secrets and variables → Actions → Variables**. Under
   **Repository variables**, set `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` to the public project values used locally.
3. On the **Secrets** tab, add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`
   under **Repository secrets**. Use a token scoped to the existing Worker's account
   with permission to deploy Workers and update `oshi.market`. Never commit the token.
   The workflow uses repository configuration without a GitHub Environment, so it
   also works in private repositories on GitHub Free, subject to Actions usage limits.
4. Push the workflow to `main`, then inspect **Actions → Check and deploy Workers**.
   For a manual retry, choose **Run workflow** on `main`. Check the deployment output
   and the site after completion.

When migrating from the old `production` environment, add all four repository-level
values before deploying this workflow. Environment-only values are no longer read.
Keep the old environment and token until a deployment succeeds with the new setup.
If you issued a replacement token, revoke the old token after verifying the deployment.
The workflow does not change repository visibility. See the [deployment credential
decision](docs/ADR-006-repository-deploy-secrets.md) for the scope and tradeoffs.

The application targets `oshi.market` via [wrangler.jsonc](wrangler.jsonc). Local
deployment through Mew's **Workers 배포** button uses the same script and requires
the Cloudflare environment variables in the Mew host's execution environment.

See [GitHub's environment configuration guide](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)
for environment Variables, Secrets, and protection rules. The feature contract is in
[SPEC](docs/SPEC.md), with local verification and outstanding activation steps in the
[work log](docs/WORKLOG.md).

## Withdrawal approval deployment

The deployment workflow prepares [migration 051](supabase/051_withdrawal_approval.sql) and
[media verification 052](supabase/052_withdrawal_media_completion.sql) with
`SUPABASE_ACCESS_TOKEN` after checks pass. Add `SUPABASE_SERVICE_ROLE_KEY` to repository
Secrets for the server-only approval endpoint. The deployment sync passes the value
through stdin to the existing Worker independently of payment activation. It does not
automatically approve pending requests. See [withdrawal operations](docs/WITHDRAWAL.md)
for deletion, private retention, retries, access guards and remaining retention decisions.

## Phone verification and trader report deployment

The workflow prepares migrations 061–063 after checks pass. Repository Secrets
`PHONE_HASH_SECRET` (at least 32 random characters) and `SUPABASE_SERVICE_ROLE_KEY`
are required by the deployment checks and synced to the existing Worker through stdin.
Keep the hash secret stable; changing it affects phone-number uniqueness.

Configure SOLAPI credentials and the registered sender in Worker Secrets before issuing
production SMS codes. Local console codes never grant production trading access.
See [phone operations](docs/IDENTITY-VERIFICATION.md) for setup and
[reporting operations](docs/REPORTING.md) for account and bank restrictions, review, and release.

## Launch readiness and availability

The initial beta is being prepared for bank transfers directly to sellers.
New safe payment checkout is disabled in the UI, API, and database by migration 058. Migration 059 separates
refund agreement, seller transfer notice, and buyer receipt confirmation. Existing
payment sessions and their refund handling are preserved. Actual transfers stay
prohibited until phone verification, policies, dispute operations, and checks with
real accounts meet the [beta launch conditions](docs/LAUNCH.md#계좌-직거래-베타-전환-순서).

The workflow prepares migration 060 before the global withdrawal readiness check
when the existing 057 cart request table lacks its withdrawal policy and write
guard. It checks again after preparing 057, then prepares 058 and 059 before app
deployment. Partial or unexpected definitions stop deployment. This workflow does
not enable migration 044 or live trading.

See the [current launch assessment](docs/LAUNCH.md) for open release blockers and the
[operator setup steps](docs/LAUNCH-SETUP.md) for contracts, login SMTP, policy inputs,
backup restoration, real-account testing, and monitoring activation.

Run `npm run check:site` for read-only HTTP checks of the production home, search,
login, and support pages. To check a local development server, set
`SITE_CHECK_ORIGIN=http://127.0.0.1:45435`. The command checks HTTP 200, HTML, and
HSTS on HTTPS. It does not test page content, authentication, database permissions,
payments, or settlement.

The [Site availability workflow](.github/workflows/site-check.yml) supports manual
runs. Scheduled checks require the repository variable `SITE_MONITOR_ENABLED=true`.
Confirm Actions usage limits and failure-notification delivery before enabling it.
This workflow does not install packages, build, deploy, or read secrets.
