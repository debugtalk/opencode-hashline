# Changelog

## [0.2.0] — 2026-06-29

### Changed

- **Depend on `@oh-my-pi/hashline`** — removed vendored `src/core/` (16 files, ~6800 lines); this repo is now a thin OpenCode adapter only
- **`vitest` → `bun:test`** — removed `vitest` dev dependency and `vitest.config.ts`; all 8 test files use `bun:test`

### Removed

- **Block resolution** (`SWAP.BLK`) — tree-sitter native bindings not bundled; use `SWAP N.=M:` line ranges instead
- **Repair mode** — Patcher pool and 3-way merge recovery removed; on drift, re-read and retry
- **`computeTag` export** — no longer exposed from `read-snapshot.ts`

### Added

- `docs/publish.md` — npm publish instructions

## [0.1.0] — 2026-06-27

### Added

- **Initial release**: hashline patch language plugin for OpenCode
- **`edit` tool override** — line-anchored, tag-verified edits replace the built-in exact-string `edit` tool
- **Read hook** — `tool.execute.after` hook injects `[path#TAG]` snapshot tags into all `read` output
- **`InMemorySnapshotStore`** — session-level tag caching and validation
- **3-way merge recovery** — drift recovery via snapshot history for stale-tag edits (removed in 0.2.0)
- **Format v2 syntax** — `SWAP`/`DEL`/`INS.PRE`/`INS.POST`/`INS.HEAD`/`INS.TAIL`/`REM`/`MV` with `.=` range separator
- **Block resolution** — `SWAP.BLK N:` via tree-sitter parser (removed in 0.2.0)
- **Vendored core** — full hashline engine from oh-my-pi under `src/core/` (removed in 0.2.0)
- **Comprehensive test suite** — 63 tests across 8 files: core patch/format/tag/recovery, hook, tool-edit, workflow
- **Comparison test suite** — T1-T8 scenarios quantifying hashline vs builtin edit in token efficiency, drift detection, recovery, and safety
- `docs/test-design.md` — 32-scenario test matrix
- `docs/comparison-report.md` — quantitative comparison report (hashline vs builtin edit vs full-write)
- `docs/cross-platform-plugins.md` — cross-platform plugin support research note
