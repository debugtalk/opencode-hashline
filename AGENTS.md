# AGENTS.md

## Commands

```bash
tsc --noEmit          # type-check (src + tests)
bun test tests/       # tests (Bun test runner)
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
| `src/read-snapshot.ts` | Records file snapshots for read hook (Node `fs` for path resolution) |
| `src/opencode-plugin.ts` | Runtime shim for `@opencode-ai/plugin` SDK — provides `Plugin`, `tool()`, `Hooks` types + implementations (not on public npm) |

Hashline **core** (`Patch`, `Patcher`, `InMemorySnapshotStore`, `NodeFilesystem`, …) comes from **`@oh-my-pi/hashline`** — do not vendor `src/core/` again.

## Key constraints

- **Bun runtime** — `@oh-my-pi/hashline` uses `Bun.file` / `Bun.hash.xxHash32`; OpenCode and tests run under Bun (`bun vitest`, `bun >= 1.3.14`).
- **`@opencode-ai/plugin` is NOT installable** — it's on a private registry (`bnpm.byted.org`). The local `src/opencode-plugin.d.ts` mirrors its `Plugin`, `tool()`, `Hooks` types. Do NOT add it as a dependency.
- **The plugin overrides the built-in `edit` tool** — registered as `edit` in the hooks `tool` map. This is intentional: OpenCode custom tools with the same name as built-in tools take precedence.
- **`SWAP.BLK N:` is not supported** — tree-sitter block resolution requires Rust native bindings (`pi-natives`). The core block resolver seam accepts an optional resolver; we don't wire one.
- **Upstream hashline** — bugfixes and features go to [oh-my-pi `packages/hashline`](https://github.com/can1357/oh-my-pi); bump `@oh-my-pi/hashline` here.

## TypeScript quirks

- `.md` imports use `import ... with { type: "text" }` from `@oh-my-pi/hashline/prompt.md`. Requires `"module": "preserve"` in tsconfig.

## Distribution

```bash
npm install @debugtalk/opencode-hashline --save-dev
```

Then in `opencode.json`:
```json
{ "plugin": ["@debugtalk/opencode-hashline"] }
```

The plugin is discovered via the `Plugin`-typed named export (`opencodeHashlinePlugin`) — same convention as `@debugtalk/opencode-dap`.
