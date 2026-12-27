# Production topology and deploy

This is the source of truth for **how Family Recipes is hosted and released**. Workflow YAML is the source of truth for **exact steps**. Do not invent Azure resources, GitHub variables, identities, or URLs that are not listed here or in the workflows.

Audience: engineers and coding agents changing CI, App Service, SQL access, Entra, or runtime config.

## System

```
GitHub (nelefelt/family-recipes)
  PR  ──► jobs: test, api-contract, frontend-test, e2e   (required checks)
  main ──► package ──► deploy               (only if DEPLOY_ENABLED=true)
                 │         │
                 │         ├─ OIDC ──► user-assigned identity ──► Azure control plane
                 │         ├─ efbundle ──► Azure SQL (data plane)
                 │         └─ zip deploy ──► App Service (api, web)
                 │
                 └─ artifacts: api-package, web-package, efbundle

Entra External ID tenant "Nelefelts recept"   Microsoft Entra tenant "Standardkatalog"
  end-user sign-in (CIAM)                       Azure subscription, App Service, SQL, billing
  app registrations + user flow + branding      managed identities + RBAC
```

Two Microsoft directories. They are not interchangeable. Hosting and IAM live in **Standardkatalog**. People who cook recipes sign in through **Nelefelts recept** (`familyrecipesnelefelt.ciamlogin.com`). That is the External ID tenant’s display name, which shows in the one-time code email; it was "Family Recipes" before the sign-in branding. The sign-in pages are branded from `branding/entra/` by hand: [entra-branding.md](entra-branding.md).

## Runtime

Region: Sweden Central. Resource group: `rg-family-recipes`. Infra is portal-managed; this repo does not provision Azure.

| Resource | Azure name | Runtime |
|---|---|---|
| App Service plan (Linux B1, shared) | `plan-family-recipes` | — |
| API | `familyrecipes-api-nelefelt` | .NET 10 |
| Web | `familyrecipes-web-nelefelt` | Node 24, Next.js standalone, start `node server.js` |
| SQL server / database | `familyrecipes-sql-nelefelt` / `familyrecipes` | Azure SQL, Entra-only auth |
| Deploy identity | `id-familyrecipes-deploy` | User-assigned managed identity |
| Storage account / container | `stfamilyrecipesnelefelt` / `recipe-images` | StorageV2, Standard LRS, Hot. Recipe images ([ADR 0002](adr/0002-recipe-images-are-private-and-read-through-sas.md)) |

Public URLs are the App Service **unique** hostnames (`*.swedencentral-01.azurewebsites.net`), stored in GitHub `AZURE_API_BASE_URL` and `AZURE_WEB_BASE_URL`. Do not use `https://{app}.azurewebsites.net`; DNS will fail.

The database is serverless on the free offer (`GP_S_Gen5_2`, auto-pause after 60 minutes, `freeLimitExhaustionBehavior: AutoPause`), and the API has Always On off. After an idle hour the first request waits for both to wake, which can take up to a minute. The API retries transient SQL errors (`EnableRetryOnFailure`) rather than returning 500, and the web app calls `GET /health/ready` on page load so the database wakes while the user signs in. Do not add a keep-alive ping: a database that never pauses uses the monthly free vCore seconds in 2–3 days, and then stays paused for the rest of the month. `/health` checks only that the API answers. `/health/ready` also checks the database, and is anonymous so the sign-in page can call it.

SQL is Entra-only. There is no SQL username/password. The API never opens a SQL firewall rule; only the GitHub runner does, for the duration of `efbundle`.

Blob Storage is Entra-only too. Settings on `stfamilyrecipesnelefelt`:

- Access: shared key access off, so there is no account key to use. Anonymous blob access off; `recipe-images` is private.
- Transport: TLS 1.2 minimum, HTTPS only.
- Network: public network access on, default action Allow. Browsers load images straight from the blob endpoint with read-only SAS links that the API signs with a user delegation key. The links and Entra are the protection, not the network.
- Data protection: blob and container soft delete for 7 days ([ADR 0004](adr/0004-image-writes-favour-orphans-over-broken-images.md)). Versioning off.
- Not configured: no private endpoint, CDN or diagnostic settings.
- Microsoft Defender for Storage is off for the subscription: `Microsoft.Security` is not registered. `Microsoft.Storage` was registered for this account.
- Tag `app=family-recipes`.

The deploy pipeline does not touch storage.

## Identity

Azure RBAC (control plane) and SQL users (data plane) are separate. An IAM role never grants `SELECT`. A SQL user never starts an App Service deploy.

| Principal | Kind | Azure RBAC | SQL database roles |
|---|---|---|---|
| `id-familyrecipes-deploy` | User-assigned MI. Federated credential subject: `repo:<org-id>/<repo-id>:environment:production` | Website Contributor on **each** web app. Custom role **SQL Firewall Rule Operator** on the **SQL server** (`Microsoft.Sql/servers/firewallRules` only) | `db_ddladmin`, `db_datareader`, `db_datawriter` |
| API app `familyrecipes-api-nelefelt` | System-assigned MI | None on the SQL *resource*. It does not manage Azure. Storage Blob Data Contributor on container `recipe-images` only. Storage Blob Delegator on `stfamilyrecipesnelefelt`, to get user delegation keys for SAS. | `db_datareader`, `db_datawriter` |
| End users | CIAM user flow `FamilyRecipesSignUpSignIn` | None | None. They call the API with a JWT. |

The API connects with App Setting `ConnectionStrings__DefaultConnection` using `Authentication=Active Directory Default`. The token is the app’s system-assigned identity. The database guest list is `CREATE USER … FROM EXTERNAL PROVIDER` inside the database, not an IAM assignment on the SQL server.

GitHub authenticates with OIDC (`azure/login@v2` + `id-token: write`). No Azure client secret is stored in GitHub.

## Pipeline

Workflows: `.github/workflows/ci.yml`, `.github/workflows/rollback.yml`.

| Trigger | Jobs | Notes |
|---|---|---|
| Pull request | `test`, `api-contract`, `frontend-test`, `e2e` | Required. `package` / `deploy` do **not** run on PRs. |
| Push to `main` and `vars.DEPLOY_ENABLED == 'true'` | `test`, `api-contract`, `frontend-test`, `e2e` → `package` → `deploy` | The four check jobs run in parallel and `package` needs all of them. `package` and `deploy` use GitHub environment `production` (deployment branch: `main` only). |

`e2e` runs Playwright against an E2E web build and a test-only API host (`tests/FamilyRecipes.Api.E2EHost`) with SQL Server in Docker. It has no job-level `if` or path filter, because a skipped job in `needs` would also skip `package` and `deploy`.
| `workflow_dispatch` on `main` | `rollback` | Restores `api-package` and `web-package` from a previous green `run_id`. Does **not** run `efbundle`. Schema is not reversed. |

`DEPLOY_ENABLED` is a **repository** variable (job-level `if` runs before environment binding). Everything else listed below is on environment `production`.

`deploy` and `rollback` share concurrency group `production` (`cancel-in-progress: false`).

Deploy order: open runner IP on SQL firewall → `efbundle` → delete firewall rule → zip-deploy API → zip-deploy web → smoke `GET {AZURE_API_BASE_URL}/health` and `GET {AZURE_WEB_BASE_URL}/`. A red smoke test means the job failed; the new zip may already be on the apps.

The smoke test polls every 10 seconds and stops as soon as both apps serve the build it deployed, for at most 5 minutes in total. A zip deploy starts a new container, and App Service waits for its warm-up probe, which has taken 100–110 seconds on B1, before it sends traffic there. Until then the **old** container keeps answering, often with 200. Do not shorten the window below that.

HTTP 200 alone therefore proves nothing (run 52162361366 passed while both old containers still served). Both apps return the header `X-Build-Version` with the commit SHA of their build, and the smoke test passes only when it equals `github.sha`:

- API: `package` publishes with `-p:SourceRevisionId=<sha>`. The SDK puts it in the assembly's informational version (`1.0.0+<sha>`), and `/health` and `/health/ready` return the part after `+` (`FamilyRecipes.Api/Health/BuildVersion.cs`). The body is still `Healthy`, the endpoints stay anonymous, and `/health` still does not touch the database.
- Web: `package` builds with `BUILD_VERSION=<sha>`, and `next.config.ts` adds the header to every route through `headers()` (`family-recipes-web/lib/build-version.ts`). Next.js evaluates it at build time into `.next/routes-manifest.json`. It is not `NEXT_PUBLIC_*`, so it is not in the browser bundle. Local and E2E builds send no header.
- `package` fails if the SHA is missing from `artifacts/api/FamilyRecipes.Api.dll` or `artifacts/web/.next/routes-manifest.json`, so a broken build id fails before deploy instead of after a 5-minute wait.

The SHA is not sensitive: the repository is public. Each log line of the smoke test shows which build answered, for example `HTTP 200 from build 75707d8…, want a1b2c3d… (old container still answering)`.

Known gap: `rollback.yml` still smoke-tests with `curl --retry` on HTTP 200 only, so an old container can pass it too. It should compare `X-Build-Version` with the head SHA of the restored `run_id` (packages from runs before this change carry no header). Tracked as a follow-up.

`package` dummy connection string for `dotnet ef migrations bundle` is CI-only (efbundle still needs a connection string at build). Production connection is injected at migrate time.

`efbundle` signs in with `Authentication=Active Directory Default` and `AZURE_TOKEN_CREDENTIALS=AzureCliCredential`, so it uses only the az CLI session that `azure/login` opened for the deploy identity. Without that variable, `DefaultAzureCredential` tries managed identity first. On some hosted runners the metadata endpoint answers 401, Azure.Identity treats that as a hard failure, and the chain stops before the CLI credential (deploys of #41 and #45). Keep the variable on the migration step only. The API at runtime still uses its system-assigned identity.

E2E uses a fake sign-in, enabled only by `E2E_BUILD=1` in `family-recipes-web/playwright.config.ts`. That build goes to `.next-e2e` and is never uploaded. `package` fails if the marker `e2e-fake-auth` is found in `artifacts/web`.

Next.js `NEXT_PUBLIC_*` is compiled into the web artifact during `package`. Changing App Service settings does not update those values; re-run `package`.

`web-package` upload **must** set `include-hidden-files: true`. Without it, `.next` is dropped and the app returns 503 (`no production build`).

## Configuration inventory

| Value | Lives in | Used by |
|---|---|---|
| `DEPLOY_ENABLED` | GitHub **repository** variable | Job `if` on `package` / `deploy` |
| `AZURE_CLIENT_ID`, `AZURE_TENANT_ID`, `AZURE_SUBSCRIPTION_ID` | Environment `production` | OIDC login (Standardkatalog / deploy MI) |
| `AZURE_RESOURCE_GROUP`, `AZURE_SQL_SERVER`, `AZURE_SQL_DATABASE`, `AZURE_API_APP_NAME`, `AZURE_WEB_APP_NAME` | Environment `production` | Azure CLI + zip deploy |
| `AZURE_API_BASE_URL`, `AZURE_WEB_BASE_URL` | Environment `production` | Smoke tests; web URL is also the SPA origin |
| `NEXT_PUBLIC_MSAL_*`, `NEXT_PUBLIC_API_SCOPE`, `NEXT_PUBLIC_API_BASE_URL` | Environment `production` | Web **build** in `package` |
| `ConnectionStrings__DefaultConnection` | API App Service settings | Runtime SQL (`Active Directory Default`) |
| `RecipeImages__BlobServiceUri` = `https://stfamilyrecipesnelefelt.blob.core.windows.net/`, `RecipeImages__ContainerName` = `recipe-images` | API App Service settings | Recipe image storage, through the API's managed identity. No secret. |
| `Cors__AllowedOrigins__0` | API App Service settings | Must equal the unique web hostname |
| `Access__AllowedEmails__0`, `__1`, ... | API App Service settings | Family allowlist. One email per setting, matched case-insensitively against the token's `email` claim. Anyone else gets 403. The API refuses to start with an empty list. Not in the repo: personal data. |
| `RecipeImport__ApiKey` | API App Service settings | Claude API key for recipe import (ADR 0005). Secret: never in the repo. Without it the API starts and imports answer 503. Cost guard: the monthly spend limit in the Anthropic Console. |
| `RecipeImport__Model` | `appsettings.json`, optionally overridden in App Service | The Claude model recipe import uses. Change it without a deploy by setting it in App Service. |
| `RecipeImageGeneration__ApiKey` | API App Service settings | OpenAI API key for AI-generated recipe images (ADR 0008). Secret: never in the repo. Without it the API starts and generation answers 503. Cost guard: a project in the OpenAI dashboard with a hard monthly budget of 5 USD (requests stop with 429 when it is reached) and an alert at 2.50 USD. |
| `RecipeImageGeneration__Model`, `__Quality`, `__Size`, `__OutputFormat`, `__MaxConcurrentPerUser`, `__MaxPerHourPerUser` | `appsettings.json`, optionally overridden in App Service | The image model and its settings, and the per-user limits. Validated on start, so a typo stops the API instead of failing on the first image. |
| `email` optional claim in the **access token** | The API's Entra app (`AzureAd:ClientId`) in the CIAM tenant, Token configuration | The allowlist check. Without it every user gets 403. |
| `AzureAd` (tenant, client, audience/scope) | `FamilyRecipes.Api/appsettings.json` | API token validation (CIAM tenant) |
| SPA redirect URIs | Entra app **FamilyRecipes.Web** in the CIAM tenant | Production unique web URL (trailing `/`) and localhost |
| Sign-in page branding: custom CSS, banner logo, favicon, background colour, layout; Swedish strings; tenant display name | CIAM tenant: Company branding, user flow `FamilyRecipesSignUpSignIn` › Languages, Tenant properties. Source files in `branding/entra/` | Look of the Microsoft-hosted sign-in pages only ([entra-branding.md](entra-branding.md), ADR 0010). Applied by hand; the pipeline does not touch it. |
| Web start command `node server.js`, `HOSTNAME`, `SCM_DO_BUILD_DURING_DEPLOYMENT=false` | Web App Service settings | Standalone Node; Kudu must not rebuild |

Local development is a different process and a different config load: API user secrets → local SQL; web `.env` → `localhost`. Same repository, not the same connection string or origin. The allowlist goes in user secrets too: `dotnet user-secrets set "Access:AllowedEmails:0" "<your sign-in email>" --project FamilyRecipes.Api`. Tests and the E2E host set their own `@family.test` addresses. For recipe import, set the Claude key the same way: `dotnet user-secrets set "RecipeImport:ApiKey" "<key>" --project FamilyRecipes.Api`. For AI-generated recipe images, the OpenAI key: `dotnet user-secrets set "RecipeImageGeneration:ApiKey" "<key>" --project FamilyRecipes.Api`.

Recipe images run against Azurite locally: `docker compose up` starts it next to SQL Server, `appsettings.Development.json` sets `RecipeImages__ConnectionString=UseDevelopmentStorage=true`, and the API creates the `recipe-images` container on start in Development only. Integration tests and the E2E host start their own Azurite with Testcontainers. Set exactly one of `RecipeImages__BlobServiceUri` and `RecipeImages__ConnectionString`; the API refuses to start otherwise.

## Agent contract

Read this file and the workflow YAML before changing deploy, identity, App Service, SQL auth, CORS, Entra redirects, or GitHub environments.

Do:

- Keep required PR checks as `test`, `api-contract`, `frontend-test` and `e2e` only.
- Keep OIDC; do not add Azure secrets to GitHub.
- Apply schema with `efbundle` in `deploy`, never in application startup.
- Scope deploy RBAC to the two web apps plus the SQL firewall custom role. Do not grant subscription or resource-group Contributor to the deploy identity.
- After adding an EF migration, expect `deploy` (not the API process) to apply it.
- After changing `NEXT_PUBLIC_*`, change the GitHub environment variable and ship via `package`.

Do not:

- Provision, rename, or delete Azure resources from an agent session unless a human explicitly asks.
- Treat Website Contributor (or any Azure IAM role) as database access.
- Put SQL passwords in config; the server is Entra-only.
- Turn on shared key access or anonymous blob access on `stfamilyrecipesnelefelt`, or put storage keys or long-lived SAS tokens in config.
- Grant the API identity storage roles broader than `recipe-images` (data) and the account (delegator).
- Run `efbundle` from `rollback.yml`.
- Set `E2E_BUILD` anywhere except `playwright.config.ts`, or remove the `e2e-fake-auth` check from `package`.
- Smoke-test against `*.azurewebsites.net` instead of the unique regional hostname.
- Let the deploy smoke test pass on HTTP 200 without checking `X-Build-Version`, or drop `-p:SourceRevisionId` / `BUILD_VERSION` from `package`.
- Upload `web-package` without hidden files.
- Widen the federated credential subject away from `environment:production` on `main`.
- Point `AzureAd` at Standardkatalog, or create App Service resources in the CIAM tenant.
