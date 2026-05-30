# Monorepo Analysis: `modern-scada-digital-twin-platform`

---

## ✅ What Is Correct

### Folder Organization
- Clean three-zone separation: `apps/`, `packages/`, `infrastructure/` — correct intent.
- Apps are well-differentiated by runtime: `hmi-web` (Next.js), `scada-server` (NestJS), `simulator` (Node).
- Packages use a proper scoped namespace: `@scada/types`, `@scada/utils`, `@scada/protocol`, `@scada/ui-configs`.
- Each workspace member has its own `package.json`, `tsconfig.json`, and `Dockerfile`.

### pnpm Workspace
- `pnpm-workspace.yaml` is minimal and correct.
- Root `package.json` is `"private": true` — correct.
- `pnpm-lock.yaml` is committed — correct.

### TypeScript Packages
- All 4 shared packages have identical, well-structured `tsconfig.json` (same target, strict, outDir/rootDir).
- `declaration: true` and `types` field in `package.json` are present — packages expose type definitions properly.
- `@scada/types` has well-structured domain types: `ProcessVariable`, `Alarm`, `Device`, `ApiResponse<T>`.

---

## ❌ Critical Problems

### 1. Internal packages are NOT declared as workspace dependencies
**This is the most severe issue.** None of the apps list `@scada/*` packages in their `dependencies`. They only reference them via TypeScript `paths`:

```json
// apps/hmi-web/package.json — missing:
"@scada/types": "workspace:*",
"@scada/ui-configs": "workspace:*",
"@scada/utils": "workspace:*"
```

Without these declarations, pnpm creates no symlinks, and **runtime `require()`/`import` of these packages will fail**. The `paths` trick in `tsconfig.json` only works during TypeScript compilation — it is not a substitute for real workspace dependency declarations.

### 2. Dockerfiles use `npm install` instead of `pnpm` — and are structurally broken for a monorepo

Every Dockerfile:
- Uses `npm install` in a `pnpm` monorepo — already inconsistent.
- Only copies the app's own `package.json` and `src/` — **the shared `packages/` are never copied into the build context**, so `@scada/*` packages would be completely unavailable at build time.
- Docker Compose build contexts are set to individual app directories (e.g. `context: ../../apps/hmi-web`), meaning the monorepo root is never included.

### 3. `scada-server` TypeScript config deliberately disables safety checks

```json
// apps/scada-server/tsconfig.json
"strictNullChecks": false,
"noImplicitAny": false,
"strictBindCallApply": false,
"forceConsistentCasingInFileNames": false,
"noFallthroughCasesInSwitch": false
```

- `hmi-web` has `"strict": true`.
- `simulator` has `"strict": true` but then overrides `"strictNullChecks": false` — contradictory.
- `scada-server` has neither `strict` nor individual flags enabled.

**Three apps have three completely different levels of type safety.**

### 4. `@scada/protocol` is completely unused
Not referenced by any app. Not in any `dependencies`. It is dead code at the package level.

---

## ⚠️ Significant Issues

### Massive devDependency duplication
The following are repeated verbatim across **6–8 packages**:

| Package | Duplicated in |
|---|---|
| `typescript: "^5.3.3"` | root + all 6 workspace members = **7×** |
| `@types/node: "20.11.16"` | all 7 workspace members |
| `eslint: "^8.42.0"` | 6 workspace members |
| `prettier: "^3.0.0"` | 6 workspace members |
| `@typescript-eslint/eslint-plugin: "^6.0.0"` | 6 workspace members |
| `@typescript-eslint/parser: "^6.0.0"` | 6 workspace members |
| `eslint-config-prettier: "^9.0.0"` | 6 workspace members |
| `eslint-plugin-prettier: "^5.0.0"` | 6 workspace members |
| `rxjs: "^7.8.1"` | `scada-server` + `simulator` |

There is no shared `packages/tsconfig` or `packages/eslint-config` tooling package. This is the standard fix: extract a `@scada/config-typescript` and `@scada/config-eslint` package, hoist shared tools to root.

### No `tsconfig.base.json` at the root
All packages copy-paste identical compiler options. A root `tsconfig.base.json` would be extended by all workspace members, eliminating duplication and enforcing consistency.

### TypeScript `target` inconsistency
- `hmi-web`: `"target": "ES2017"`
- Everything else: `"target": "ES2021"`

### No `packageManager` field in root `package.json`
```json
"packageManager": "pnpm@8.x.x"
```
This field is missing — it enforces the correct package manager and version for all contributors.

### `pnpm-workspace.yaml` missing `infrastructure/`
If infrastructure tooling ever needs its own `package.json`, it won't be picked up.

### `build:all` has no guaranteed build order
`pnpm -r build` runs across all workspaces but won't guarantee packages are built before apps unless apps properly declare workspace dependencies (which they don't). The build will race or fail.

---

## 🔧 What Should Be Refactored

### Priority 1 — Fix workspace wiring (blocker)
Add workspace dependencies to each app:
```json
// apps/hmi-web/package.json
"dependencies": {
  "@scada/types": "workspace:*",
  "@scada/ui-configs": "workspace:*",
  "@scada/utils": "workspace:*",
  "next": "14.1.0",
  "react": "18.2.0",
  "react-dom": "18.2.0"
}
```
Do the same for `scada-server` and `simulator`.

### Priority 2 — Fix Dockerfiles for monorepo context
Dockerfiles must be built from the monorepo root and include `packages/`:
```dockerfile
# Build context must be the monorepo root
COPY packages/ ./packages/
COPY apps/hmi-web/ ./apps/hmi-web/
RUN pnpm install --filter hmi-web...
```
Update `docker-compose.yml` to set `context: ../..` (monorepo root) for all services.

### Priority 3 — Extract shared tooling packages
Create:
- `/packages/tsconfig/` — base `tsconfig.json` extended by all members
- `/packages/eslint-config/` — shared ESLint rules

Remove the 6× duplicated `eslint`, `prettier`, `@typescript-eslint/*` devDependencies from individual packages and hoist them to root.

### Priority 4 — Unify TypeScript strictness
All workspace members should extend a shared base and use `"strict": true` uniformly. Remove the contradictory flag combinations in `scada-server` and `simulator`.

### Priority 5 — Minor housekeeping
- Add `"packageManager": "pnpm@8.x.x"` to root `package.json`.
- Add `"engines": { "node": ">=20", "pnpm": ">=8" }`.
- Remove deprecated `version: '3.8'` from `docker-compose.yml`.
- Fix README: it instructs using `npm init -y` to create packages in a pnpm monorepo — should be `pnpm init`.
- Fix `ui-configs/src/index.ts` labels which are in Portuguese (`'Baixa'`, `'Média'`, `'Alta'`) while all other code and docs are in English.
- Add tests: no Jest/Vitest config or test files exist anywhere.

---

## Summary Table

| Area | Status | Severity |
|---|---|---|
| Folder structure intent | ✅ Correct | — |
| `pnpm-workspace.yaml` | ✅ Correct | — |
| Workspace dependency declarations | ❌ Missing entirely | **Critical** |
| Dockerfiles (monorepo context) | ❌ Broken | **Critical** |
| TypeScript strictness uniformity | ❌ Inconsistent | High |
| DevDependency deduplication | ⚠️ Massive duplication | High |
| Shared `tsconfig.base.json` | ⚠️ Missing | Medium |
| Build order guarantee | ⚠️ Unguaranteed | Medium |
| `@scada/protocol` usage | ⚠️ Dead package | Medium |
| `packageManager` field | ⚠️ Missing | Low |
| Tests | ❌ None exist | High |
