# AGENTS.md

## Commands

```bash
tsc --noEmit          # type-check (src + tests)
bun test tests/       # tests (Bun test runner)
```

There is no build step. The package exports raw `.ts` source files directly.

## Architecture

This is a **single-package OpenCode plugin** — not a monorepo.

| File | Role |
|------|------|
| `src/plugin.ts` | Plugin entry point — exports `opencodeHashlinePlugin: Plugin` |
| `src/index.ts` | Barrel — re-exports everything from `plugin.ts` |
| `src/tool-edit.ts` | `edit` tool implementation using `tool()` helper |
| `src/hook-read.ts` | `tool.execute.after` hook — injects `[path#TAG]` into read output |
| `src/read-snapshot.ts` | Records file snapshots for read hook (Node `fs` for path resolution) |
| `src/store.ts` | Factory — creates `InMemorySnapshotStore` instance |
| `src/prompt.d.ts` | Type declaration for `.md` imports from `@oh-my-pi/hashline` |

Hashline **core** (`Patch`, `Patcher`, `InMemorySnapshotStore`, `NodeFilesystem`, …) comes from **`@oh-my-pi/hashline`**.

## Dependencies

| Package | Role |
|---------|------|
| `@oh-my-pi/hashline` | Core patch engine (Bun-native, uses `Bun.file` / `Bun.hash.xxHash32`) |
| `@opencode-ai/plugin` | OpenCode Plugin SDK — provides `Plugin`, `tool()`, `ToolContext`, `Hooks` types |

## Behavior

- **Overrides the built-in `edit` tool** — registered as `edit` in the hooks `tool` map. OpenCode custom tools with the same name as built-in tools take precedence.
- **Tag-verified edits** — every edit must reference a `[path#TAG]` header matching the file's last-read snapshot. Stale or fabricated tags are rejected.

## Limitations

- **`SWAP.BLK N:` not supported** — tree-sitter block resolution requires Rust native bindings (`pi-natives`), not bundled.
- **No 3-way merge in adapter** — the plugin adapter returns "re-read and retry" on `MismatchError`. 3-way merge exists in `@oh-my-pi/hashline` core but is not wired.

## Upstream

Bugfixes and features go to [oh-my-pi `packages/hashline`](https://github.com/can1357/oh-my-pi). Bump `@oh-my-pi/hashline` version here after upstream releases.

## TypeScript

- `.md` imports use `import ... with { type: "text" }` — requires `"module": "preserve"` in tsconfig.
- The `tool.schema` helpers (`tool.schema.string()`, etc.) resolve to Zod schemas (provided by `@opencode-ai/plugin`).

## Distribution

```bash
opencode plugin @debugtalk/opencode-hashline
```

Or manually:

```bash
npm install @debugtalk/opencode-hashline --save-dev
```

Then in `opencode.json`:
```json
{ "plugin": ["@debugtalk/opencode-hashline"] }
```

The plugin is discovered via the `Plugin`-typed named export (`opencodeHashlinePlugin`).
