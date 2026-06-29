# AGENTS.md

## Commands

```bash
tsc --noEmit          # type-check only (no build step)
```

There is no build step. The package exports raw `.ts` source files directly.

## Architecture

This is a **single-package OpenCode plugin** — not a monorepo.

| Directory | Role |
|-----------|------|
| `src/plugin.ts` | Plugin entry point — exports `opencodeHashlinePlugin: Plugin` + `hashlineEditTool` |
| `src/index.ts` | Barrel — re-exports everything from `plugin.ts` |
| `src/tool-edit.ts` | `edit` tool implementation using `tool()` helper |
| `src/hook-read.ts` | `tool.execute.after` hook — injects `[path#TAG]` into read output |
| `src/core/` | Vendored hashline core library, adapted from oh-my-pi |
| `src/opencode-plugin.ts` | Runtime shim for `@opencode-ai/plugin` SDK — provides `Plugin`, `tool()`, `Hooks` types + implementations (not on public npm) |
| `src/diff.d.ts` | Type declarations for `diff` package (v7 does not ship types) |

## Key constraints

- **Zero Bun dependencies** — original oh-my-pi hashline used `Bun.hash.xxHash32`, `Bun.file()`, `Bun.write()`. Replaced with `node:crypto` SHA-256 and `node:fs/promises`.
- **`@opencode-ai/plugin` is NOT installable** — it's on a private registry (`bnpm.byted.org`). The local `src/opencode-plugin.d.ts` mirrors its `Plugin`, `tool()`, `Hooks` types. Do NOT add it as a dependency.
- **The plugin overrides the built-in `edit` tool** — registered as `edit` in the hooks `tool` map. This is intentional: OpenCode custom tools with the same name as built-in tools take precedence.
- **`replace block N:` is not supported** — tree-sitter block resolution requires Rust native bindings (`pi-natives`). The core block resolver seam accepts an optional resolver; we don't wire one.
- **`src/core/` is vendored** — if you need to fix a hashline bug, prefer fixing it upstream in oh-my-pi's `packages/hashline/` and re-vendoring, rather than diverging.

## TypeScript quirks

- `.md` imports use `import ... with { type: "text" }`. This requires `"module": "preserve"` in tsconfig.
- The `diff` package v7 does not ship types — `src/diff.d.ts` provides the subset used by `recovery.ts`.

## Distribution

```bash
npm install opencode-hashline --save-dev
```

Then in `opencode.json`:
```json
{ "plugin": ["opencode-hashline"] }
```

The plugin is discovered via the `Plugin`-typed named export (`opencodeHashlinePlugin`) — same convention as `@debugtalk/opencode-dap`.
