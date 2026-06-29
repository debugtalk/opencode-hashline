# AGENTS.md

## Commands

```bash
npm run check       # tsc --noEmit (type-check src + tests)
bun test tests/     # run all tests (Bun test runner)
npm run check && bun test tests/   # pre-publish verification
```

No build step — OpenCode loads `.ts` source files directly.

## Architecture

Single-package **OpenCode plugin** — thin adapter wrapping `@oh-my-pi/hashline` core. All patch engine logic is upstream.

| File | Role |
|------|------|
| `src/plugin.ts` | Entry — exports `opencodeHashlinePlugin: Plugin` (async function, not object) |
| `src/tool-edit.ts` | `edit` tool override via `tool()` helper |
| `src/hook-read.ts` | `tool.execute.after` hook — injects `[path#TAG]` into read output |
| `src/read-snapshot.ts` | Records file snapshots (Node `fs` async) |
| `src/store.ts` | Factory for `InMemorySnapshotStore` |
| `src/prompt.d.ts` | Type declaration for `.md` imports from `@oh-my-pi/hashline` |
| `tests/` | 9 test files — `bun:test`, no vitest |
| `docs/` | `test-design.md`, `comparison-report.md`, `publish.md`, `cross-platform-plugins.md` |

## Key behaviors

- **Overrides built-in `edit`** — registered as `edit` in hooks tool map; OpenCode custom tools take precedence over built-in.
- **Tag-verified edits** — every edit needs `[path#TAG]` matching file's last-read snapshot. Stale/fabricated tags rejected.
- **`SWAP.BLK N:` not supported** — tree-sitter block resolver requires `pi-natives` (Rust), not bundled. Use `SWAP N.=M:` line ranges.
- **No 3-way merge in adapter** — returns "re-read and retry" on `MismatchError`. 3-way merge exists in upstream `@oh-my-pi/hashline` core but is not wired in the adapter.

## TypeScript quirks

- `.md` imports use `import ... with { type: "text" }` → requires `"module": "preserve"` in tsconfig.
- `tool.schema` helpers (`tool.schema.string()`, etc.) resolve to Zod schemas from `@opencode-ai/plugin`.

## Dependencies

| Package | Role |
|---------|------|
| `@oh-my-pi/hashline` | Core patch engine (Bun-native, `Bun.file` / `Bun.hash.xxHash32`) |
| `@opencode-ai/plugin` | Plugin SDK — `Plugin`, `tool()`, `ToolContext`, `Hooks` |

## Distribution

```bash
opencode plugin @debugtalk/opencode-hashline       # install (auto-config)
opencode plugin @debugtalk/opencode-hashline --force # upgrade
```

Verify: `grep "opencode-hashline" ~/.local/share/opencode/log/opencode.log` → `opencode-hashline plugin loaded`

See `docs/publish.md` for npm release steps. Bugfixes/features go to [oh-my-pi/packages/hashline](https://github.com/can1357/oh-my-pi).
