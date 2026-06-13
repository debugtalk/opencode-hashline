Ported from [oh-my-pi](https://github.com/anomalyco/oh-my-pi).

# opencode-hashline

Hashline patch language plugin for [OpenCode](https://opencode.ai) — compact, line-anchored, tag-verified file edits.

Instead of exact-string matching (which forces models to re-type old content and risks drift), hashline uses **line-number anchors** combined with **content-hash tags** so every edit is validated against the exact file snapshot the model saw.

## Installation

```bash
npm install opencode-hashline --save-dev
```

Add to `opencode.json`:

```json
{
	"plugin": ["opencode-hashline"]
}
```

That's it. Restart OpenCode.

## How It Works

The plugin overrides the built-in `edit` tool and injects snapshot tags into `read` output, creating a tamper-proof feedback loop:

1. **Read** outputs `[path/file.ts#A1B2]` header — the 4-character hex tag is a content hash of the entire file
2. **Edit** accepts `[path/file.ts#A1B2]` followed by line-anchored operations — the tag validates the file hasn't changed since you read it
3. If the file drifted (someone else edited it), the edit is **rejected** with a tag mismatch error — re-read and retry

### Edit Syntax

```
[src/foo.ts#A1B2]
replace 2..2:
+    return newValue

insert after 10:
+    // new comment

delete 5..7

insert head:
+# SPDX-License-Identifier: MIT
```

| Operation | Syntax | Description |
|-----------|--------|-------------|
| Replace lines | `replace N..M:` | Replace INCLUSIVE range with body rows |
| Delete lines | `delete N..M` | Delete range, no body |
| Insert before | `insert before N:` | Insert body rows before line N |
| Insert after | `insert after N:` | Insert body rows after line N |
| Insert head | `insert head:` | Insert at file start |
| Insert tail | `insert tail:` | Insert at file end |

Body rows are `+TEXT` — the `+` prefix marks literal content. No `-old` rows, no bare context lines. The range does the deleting; the body is the final content.

### Rules

- Line numbers reference the **original** file — they don't shift as hunks apply
- Every applied edit mints a fresh `#TAG` — re-ground on the edit response or a fresh `read`
- Ranges cover **only** lines that change — stale wide ranges shred everything they span
- One hunk per range; body is final content, never old+new pairs
- On a stale-tag rejection or any surprising result: **stop and re-read**

## Configuration

No configuration needed. The plugin works out of the box.

For advanced use, you can also import the core hashline library directly:

```ts
import { Patch, Patcher, NodeFilesystem, InMemorySnapshotStore } from "opencode-hashline/core";
```

## Limitations

- **`replace block N:` not supported** — the tree-sitter block resolver is not bundled. Use line-number ranges instead.
- **`write` tool not overridden** — use the built-in `write` tool for creating new files. Hashline only edits existing files.
- **File size limit** — files larger than 4MB don't get snapshot tags (fall back to built-in edit behavior).

## License

MIT. Derived from [oh-my-pi](https://github.com/can1357/oh-my-pi)'s hashline package.
