# Changelog

## [Unreleased]

### Added

- Initial release: hashline patch language plugin for OpenCode
- Line-anchored, tag-verified `edit` tool (overrides built-in)
- Read output snapshot injection via `tool.execute.after` hook
- Core hashline library adapted from oh-my-pi (Node.js compatible, zero Bun dependencies)
- `InMemorySnapshotStore` for session-level tag caching
- 3-way merge recovery for stale-tag edits
