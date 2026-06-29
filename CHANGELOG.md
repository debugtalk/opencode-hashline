# Changelog

## [Unreleased]

### Added

- Initial release: hashline patch language plugin for OpenCode
- Line-anchored, tag-verified `edit` tool (overrides built-in)
- Read output snapshot injection via `tool.execute.after` hook
- Core hashline library adapted from oh-my-pi (Node.js compatible, zero Bun dependencies)
- `InMemorySnapshotStore` for session-level tag caching
- 3-way merge recovery for stale-tag edits
- Re-vendored core from oh-my-pi (format v2) — `replace`→`SWAP`, `delete`→`DEL`, `insert`→`INS.PRE/POST/HEAD/TAIL`, `..`→`.=`
- New file-level ops: `REM` (delete file), `MV` (move/rename file)
- Strengthened block-anchor validation, JSX echo protection, delimiter-balance correction
- Tag-based path recovery for drifted file sections
- Bun hash/I/O replaced with `node:crypto` + `node:fs/promises` (superseded: now depends on `@oh-my-pi/hashline`)

### Changed

- **Depend on `@oh-my-pi/hashline`** — removed vendored `src/core/`; this repo is OpenCode adapter only
- Tests run under **Bun** (`bun vitest run`); `engines.bun >= 1.3.14`
