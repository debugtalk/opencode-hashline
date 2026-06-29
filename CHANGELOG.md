# Changelog

## [0.2.0] — 2026-06-29

### Added

- Initial release: hashline patch language plugin for OpenCode
- Line-anchored, tag-verified `edit` tool (overrides built-in)
- Read output snapshot injection via `tool.execute.after` hook
- `InMemorySnapshotStore` for session-level tag caching
- 3-way merge recovery for stale-tag edits
- Format v2 syntax: `SWAP`/`DEL`/`INS.PRE`/`INS.POST`/`INS.HEAD`/`INS.TAIL`/`REM`/`MV`
- Strengthened block-anchor validation, JSX echo protection, delimiter-balance correction

### Changed

- **Depend on `@oh-my-pi/hashline`** — removed vendored `src/core/`; this repo is OpenCode adapter only
- **`vitest` → `bun:test`** — removed `vitest` dependency; all 8 test files use `bun:test`
- Tests run under **Bun** (`bun test`); `engines.bun >= 1.3.14`

### Removed

- Vendored `src/core/` (16 files) — now provided by `@oh-my-pi/hashline`
- Block resolution (`SWAP.BLK`) — tree-sitter resolver not bundled
- Repair mode and `computeTag` export — no longer exposed
