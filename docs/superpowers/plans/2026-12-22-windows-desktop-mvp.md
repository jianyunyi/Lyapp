# Windows Desktop MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build an installable Windows x64 Tauri application that completes the fixture-backed destination discovery, detail, trip creation, and budget summary flow.

**Architecture:** Add a React/Vite desktop frontend under `apps/desktop` and a Tauri 2 Rust shell. The shell starts and supervises the existing Go API sidecar on a loopback-only ephemeral port and exposes a restricted API request command. Extend REST v1 and both Go stores with trip duration and current-process trip listing, then use fixture data for at least three destinations.

**Tech Stack:** Tauri 2, Rust, React, TypeScript, Vite, pnpm workspace, Go REST API, NSIS.

---

## Repository map

- `apps/desktop` will contain the Windows client, API adapter, route state, accessible UI components, and Tauri shell.
- `services/api/internal/domain/models.go` and `repository/repository.go` define trip data and store operations.
- `services/api/internal/http/server.go` and its tests define REST v1 requests and responses.
- `services/api/internal/store/memory.go` and `postgres_crud.go` implement both persistence backends.
- `services/api/internal/store/schema.sql` keeps PostgreSQL schema creation and upgrades compatible.
- `packages/contracts/src/index.ts` defines the shared client-facing TypeScript data contracts.
- `scripts/build-desktop-sidecar.ps1` builds the Windows Go sidecar with its Tauri-required executable name.
- `package.json` exposes desktop build and typecheck entry points.

## Task 1: Extend the trip API contract

**Files:**
- Modify: `services/api/internal/domain/models.go`
- Modify: `services/api/internal/repository/repository.go`
- Modify: `services/api/internal/http/server.go`
- Modify: `services/api/internal/store/memory.go`
- Modify: `services/api/internal/store/postgres_crud.go`
- Modify: `services/api/internal/store/schema.sql`
- Modify: `packages/contracts/src/index.ts`
- Test: `services/api/internal/http/server_test.go`
- Test: `services/api/internal/store/memory_test.go`

- [ ] **Step 1: Add failing HTTP tests for duration and validation**

Add tests that create a trip with `duration_days: 5`, read it back with that value, reject durations `0` and `15` with `400 VALIDATION_ERROR`, and reject negative `member_count` and `budget_total_minor`. Omitted `member_count` must continue to default to one for existing callers.

- [ ] **Step 2: Run the focused API tests and verify the intended failures**

Run `go test ./internal/http ./internal/store` from `services/api`. The new assertions must fail because duration is absent and invalid values are currently accepted.

- [ ] **Step 3: Add duration and list operations**

Add `DurationDays int` to `domain.Trip`. Change `CreateTrip` to accept duration days and add `ListTrips(context.Context) ([]domain.Trip, error)` to `repository.Store`. The HTTP create body uses `duration_days`. `GET /api/v1/trips` returns `{"items":[...]}` ordered by `updated_at` descending, then ID ascending. Validate duration as 1–14, member count as positive when provided, and budget as nonnegative. Preserve the existing default of one member when the field is omitted or zero.

- [ ] **Step 4: Implement both store backends**

The memory store records duration and returns a stable, newest-first snapshot under its read lock. PostgreSQL stores duration on `trips`, returns it from create and read methods, and lists full trips including their items. Add `duration_days INTEGER NOT NULL DEFAULT 1 CHECK (duration_days BETWEEN 1 AND 14)` to new table creation and an idempotent `ALTER TABLE ... ADD COLUMN IF NOT EXISTS` migration for existing databases.

- [ ] **Step 5: Extend the shared TypeScript contract and verify API tests**

Add `durationDays: number` to `Trip`. Run `go test ./internal/http ./internal/store`, then `go test ./...` from `services/api`. Both memory and Postgres code must compile without starting a database.

- [ ] **Step 6: Commit the API contract change**

Commit only the API and contracts files with message `feat(api): add trip duration and listing`.

## Task 2: Add a desktop workspace and Tauri shell

**Files:**
- Create: `apps/desktop/package.json`
- Create: `apps/desktop/tsconfig.json`
- Create: `apps/desktop/vite.config.ts`
- Create: `apps/desktop/index.html`
- Create: `apps/desktop/src-tauri/Cargo.toml`
- Create: `apps/desktop/src-tauri/build.rs`
- Create: `apps/desktop/src-tauri/tauri.conf.json`
- Create: `apps/desktop/src-tauri/capabilities/default.json`
- Create: `apps/desktop/src-tauri/src/main.rs`
- Create: `scripts/build-desktop-sidecar.ps1`
- Modify: `package.json`

- [ ] **Step 1: Add a failing shell configuration check**

Add a small Node test under `apps/desktop/src-tauri` that reads `tauri.conf.json` and asserts the app identifier, 1280×800 initial window, 1024×700 minimum size, NSIS bundle target, and x64 Windows sidecar declaration. Run it with `pnpm --dir apps/desktop exec tsx --test src-tauri/config.test.ts` and confirm it fails because the app does not exist.

- [ ] **Step 2: Create the desktop frontend package and Vite entry point**

Use the current repository’s React, TypeScript, Vite, and `@travelverse/contracts` versions. Configure Vite dev server on `127.0.0.1:1420`. Add scripts `dev`, `build`, `typecheck`, `tauri`, and `test`.

- [ ] **Step 3: Create Tauri 2 configuration**

Configure one resizable `main` window with title `行迹 TRAVELVERSE`, initial size 1280×800, minimum size 1024×700, product identifier `com.travelverse.desktop`, and NSIS as the Windows installer target. Add the Windows x64 external binary path `binaries/travelverse-api`. Configure Vite’s dev URL and production `../dist` directory.

- [ ] **Step 4: Add the Go sidecar build script**

The PowerShell script resolves the repository root from `$PSScriptRoot`, creates `apps/desktop/src-tauri/binaries`, sets `CGO_ENABLED=0`, and runs `go build -trimpath -ldflags="-s -w" -o apps/desktop/src-tauri/binaries/travelverse-api-x86_64-pc-windows-msvc.exe ./cmd/api` from `services/api`. Return a failing exit code when Go build fails.

- [ ] **Step 5: Add the shell’s local API lifecycle**

Use `tauri-plugin-shell` to launch the bundled sidecar. Reserve a loopback ephemeral TCP port, pass `TRAVELVERSE_API_ADDR=127.0.0.1:<port>` and `TRAVELVERSE_PLACES_PROVIDER=off`, and keep the child process in managed state. Probe `/api/v1/health` until ready or a 10-second deadline. Expose Tauri commands `api_status`, `restart_api`, and `api_request`. `api_request` accepts only GET or POST and paths beginning with `/api/v1/`, constructs the URL from the managed loopback base, and returns status plus JSON. End the child process when the last application window closes.

- [ ] **Step 6: Add shell lifecycle tests and run them**

Test accepted API paths, rejected absolute URLs and traversal paths, accepted GET/POST methods, rejected other methods, ready health response, startup failure status, and child cleanup. Run `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml`.

- [ ] **Step 7: Add root workspace scripts and verify configuration**

Add `dev:desktop`, `typecheck:desktop`, `build:desktop`, and `test:desktop`. Run the config test and Rust tests. Run `pnpm install --lockfile-only` and check `git diff --check`.

- [ ] **Step 8: Commit the desktop shell scaffold**

Commit desktop package/config, sidecar script, and root package changes with message `feat(desktop): add Tauri Windows shell`.

## Task 3: Build the discovery and destination detail experience

**Files:**
- Create: `apps/desktop/src/main.tsx`
- Create: `apps/desktop/src/App.tsx`
- Create: `apps/desktop/src/api/client.ts`
- Create: `apps/desktop/src/api/wire.ts`
- Create: `apps/desktop/src/components/AppShell.tsx`
- Create: `apps/desktop/src/components/DestinationCard.tsx`
- Create: `apps/desktop/src/pages/DiscoverPage.tsx`
- Create: `apps/desktop/src/pages/DestinationPage.tsx`
- Create: `apps/desktop/src/styles/tokens.css`
- Create: `apps/desktop/src/styles/app.css`
- Create: `apps/desktop/src/api/client.test.ts`
- Create: `apps/desktop/src/pages/DiscoverPage.test.tsx`
- Modify: `services/api/internal/store/memory.go`
- Modify: `services/api/internal/store/memory_test.go`

- [ ] **Step 1: Add failing tests for discovery API mapping**

Test snake_case API responses map to shared `DestinationSummary` and `PoiSummary`, search terms are URL encoded, and API errors preserve the server message. Run the tests and confirm they fail because the desktop API client does not exist.

- [ ] **Step 2: Expand fixture data to three destinations**

Add fixture-only Kyoto, Taipei, and Chiang Mai destinations, each with at least two POIs, budget ranges in CNY, recommendation reasons, stable IDs, and `source_type: fixture`. Mark budget ranges as estimates. Add tests for listing all three and searching each by name or country.

- [ ] **Step 3: Implement desktop API client**

Use `@tauri-apps/api/core` `invoke` to call the restricted `api_request` command. Map destination and POI wire types into the shared contracts. Provide `searchDestinations(query)`, `getDestination(id)`, `listTrips()`, `createTrip(input)`, and `getTrip(id)`. Propagate API messages on non-2xx responses.

- [ ] **Step 4: Add route and app shell behavior**

Use small typed React state for four routes: discovery, destination detail, trip creation, and trip overview. Keep “发现” and “我的行程” in the left rail. Clicking the logo or “发现” returns to discovery. The trip navigation opens the current-run trip list.

- [ ] **Step 5: Implement discovery page states**

Show a persistent destination search, one prominent featured destination, a recent in-memory trip section, and destination cards. Support loading skeletons, an empty-result message that preserves the query, retry after service errors, and a visible demo-data banner. Keep a single primary CTA per page.

- [ ] **Step 6: Implement destination details**

Show destination name, country, recommendation reason, estimated budget range, and POIs. Keep each location’s fixture provenance visible in the demo-data notice and label estimated prices. The primary action opens trip creation with this destination selected.

- [ ] **Step 7: Add visual tokens and layout styling**

Use the v1.1 warm background `#F7F5F1`, indigo `#5967E8`, coral `#FF725E`, butter `#FFD66B`, sky `#78C8E8`, primary ink `#25283B`, and existing spacing/radius values. Use system UI font fallbacks with Chinese support. Provide visible keyboard focus, semantic landmarks, text labels for status, and responsive overflow for the 1024×700 minimum window.

- [ ] **Step 8: Run desktop typecheck, component tests, and production frontend build**

Run `pnpm --dir apps/desktop typecheck`, `pnpm --dir apps/desktop test`, and `pnpm --dir apps/desktop build`.

- [ ] **Step 9: Commit discovery and detail UI**

Commit desktop UI and fixture changes with message `feat(desktop): add destination discovery and detail`.

## Task 4: Complete trip creation and budget summary

**Files:**
- Create: `apps/desktop/src/pages/CreateTripPage.tsx`
- Create: `apps/desktop/src/pages/TripPage.tsx`
- Create: `apps/desktop/src/lib/budget.ts`
- Create: `apps/desktop/src/lib/budget.test.ts`
- Create: `apps/desktop/src/pages/CreateTripPage.test.tsx`
- Modify: `apps/desktop/src/App.tsx`
- Modify: `apps/desktop/src/api/client.ts`

- [ ] **Step 1: Add failing budget calculation tests**

Test a CNY budget of 3,000.00 split among two travelers yields 1,500.00 each. Test zero budget and one traveler. Run `pnpm --dir apps/desktop test` and verify the new tests fail because the calculation module is absent.

- [ ] **Step 2: Implement currency display helpers**

Implement `formatCnyMinorUnits(amountMinor)` using `Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" })`, and `calculatePerPersonBudget(totalMinor, memberCount)` as integer division to two decimal places. Reject negative budgets and non-positive member counts at the form boundary.

- [ ] **Step 3: Add the trip creation form**

Collect title, duration days (1–14), member count (positive integer), budget in yuan converted to integer fen, and at least one POI. Validate each field near its input. Submit `duration_days`, `member_count`, `currency: "CNY"`, `budget_total_minor`, and `initial_poi_ids`. Disable duplicate submissions while pending and show API failures with a retry path.

- [ ] **Step 4: Add trip list and overview**

Load current-run trips from `GET /api/v1/trips`. Show an empty state that returns to discovery. On the overview, render days 1 through `duration_days`, attach each initial POI to day 1, and show total budget, per-person budget, and destination estimate range. Keep demo-only reset behavior visible.

- [ ] **Step 5: Add form and flow tests**

Test required title, day-range validation, non-positive people validation, at least one selected POI, successful API save navigation, failed save staying on the form, and trip overview budget display. Run `pnpm --dir apps/desktop test`.

- [ ] **Step 6: Run all API and desktop checks**

Run `pnpm test:api`, `pnpm typecheck:desktop`, `pnpm test:desktop`, and `pnpm build:desktop`. Run `pnpm test` and `pnpm typecheck` to verify existing mobile and admin callers.

- [ ] **Step 7: Commit trip creation and overview**

Commit with message `feat(desktop): complete trip and budget flow`.

## Task 5: Produce and verify the NSIS installer

**Files:**
- Modify: `apps/desktop/src-tauri/tauri.conf.json`
- Modify: `scripts/build-desktop-sidecar.ps1`
- Modify: `README.md`
- Test: `apps/desktop/src-tauri/`

- [ ] **Step 1: Build the Windows x64 installer**

Run `pnpm --dir apps/desktop tauri build --bundles nsis`. Confirm the output is an NSIS `.exe` under `apps/desktop/src-tauri/target/release/bundle/nsis/` and that the bundled Go sidecar starts without system Go or Docker.

- [ ] **Step 2: Run a clean-machine-equivalent smoke check**

Install the NSIS package into the current user profile. Verify discovery, search, destination details, trip creation, trip list, and budget summary. Confirm the Go server binds only to `127.0.0.1`, can be restarted from the error state, and exits when the app closes. Uninstall the package and verify removal.

- [ ] **Step 3: Document local development and installer output**

Document `pnpm dev:desktop`, `pnpm typecheck:desktop`, `pnpm test:desktop`, and `pnpm build:desktop`, and identify the NSIS output path. State that fixture-created trips reset after application exit.

- [ ] **Step 4: Commit installer and run documentation**

Commit with message `build(desktop): package Windows NSIS installer`.

## Final verification checklist

- [ ] `go test ./...` passes in `services/api`.
- [ ] `pnpm test` passes.
- [ ] `pnpm typecheck` passes, including desktop.
- [ ] `pnpm build:desktop` creates a Windows x64 NSIS installer.
- [ ] A user can search fixtures, open a destination, create a trip, and read its budget summary.
- [ ] All fixture content is labeled as demo data and estimated amounts are labeled as estimates.
- [ ] Sidecar is loopback-only, supervised, restartable, and stopped with the desktop app.
