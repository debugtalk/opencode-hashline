# Cross-Platform Plugin Support

> Research note: can `opencode-hashline` be used as a universal plugin across Claude Code, OpenAI Codex, and other AI coding agents?

## Short Answer

**No — the current package cannot be installed directly as a cross-platform plugin.**

It is built specifically for OpenCode's in-process plugin runtime. The same package format does not load in Claude Code or Codex, and two of its core features (overriding the built-in `edit` tool and injecting hash tags after `read`) are only possible in OpenCode.

However, the **hashline patch language itself can be reused** across agents if it is exposed through an MCP server or wrapped in agent-specific plugin directories.

---

## Why It Does Not Work Out of the Box

| Capability | How OpenCode Does It | Claude Code / Codex |
|---|---|---|
| Plugin shape | npm package exporting a TypeScript factory function | Directory package with `.claude-plugin/plugin.json` or `.codex-plugin/plugin.json` |
| Register/override `edit` | `tool: { edit: hashlineEditTool }` | **Not supported.** Built-in tools cannot be overridden; only new tools can be added via MCP servers |
| Inject `[path#TAG]` after `read` | `tool.execute.after` in-process hook | Claude Code hooks are declared as JSON and run external commands / HTTP / MCP tools; Codex plugin hooks are documented but not currently loaded by the runtime (see openai/codex#17331) |
| Context API | `ctx.directory`, `ctx.worktree`, `ctx.$` (Bun shell) | Different context objects and no Bun shell |
| Distribution | Listed in `opencode.json` `"plugin"` array | Installed via marketplace, `--plugin-dir`, or project-scope plugin directories |

The value chain of this plugin is:

1. `read` a file → hook appends a content-hash tag.
2. `edit` the file → plugin intercepts the call and validates the tag before applying line-anchored edits.
3. Tag mismatch → returns an error asking the model to re-read.

Steps 1 and 2 depend on OpenCode-specific hooks and tool override behavior, so the full loop cannot be ported verbatim.

---

## Recommended Path to Cross-Platform Support

The cleanest approach is a **hybrid strategy** that keeps the OpenCode experience intact while adding a portable MCP layer for other agents.

### 1. Keep OpenCode as the first-class target

Keep `src/plugin.ts` and the current npm package exactly as they are. OpenCode users continue to get:

- Native override of the built-in `edit` tool.
- Automatic `[path#TAG]` injection on `read` output.
- No extra configuration beyond `"plugin": ["@debugtalk/opencode-hashline"]`.

### 2. Keep the hashline core reusable

The hashline core (`Patch`, `Patcher`, `InMemorySnapshotStore`, …) lives in **`@oh-my-pi/hashline`** and is already free of agent runtime and filesystem assumptions. As an npm dependency, it can be imported by both the OpenCode plugin and any future MCP server.

### 3. Add an MCP server wrapper

Create a new entry point (for example `mcp-server/src/server.ts`) that exposes a single tool such as `hashline_apply`:

```json
{
  "name": "hashline_apply",
  "description": "Apply a hashline patch to a file. The patch must start with [path#TAG].",
  "inputSchema": {
    "type": "object",
    "properties": {
      "patch": { "type": "string" }
    },
    "required": ["patch"]
  }
}
```

This MCP server can be used in Claude Code, Codex, Cursor, or any other MCP-compatible client.

### 4. Provide Claude Code and Codex plugin directories

Add thin agent-specific wrappers that bundle a skill plus the MCP config:

```text
claude-plugin/
├── .claude-plugin/plugin.json
├── skills/hashline/SKILL.md      # teaches Claude the hashline syntax
└── .mcp.json                     # points to the bundled MCP server

codex-plugin/
├── .codex-plugin/plugin.json
├── skills/hashline/SKILL.md
└── .mcp.json
```

The `SKILL.md` should explain:

- How to read files and observe the current tag (or instruct the model to re-read before editing).
- The hashline syntax: `SWAP N.=M:`, `INS.POST N:`, `DEL N.=M`, etc.
- That it should call `hashline_apply` instead of the built-in `edit` tool.

### 5. Accept the differences

| Feature | OpenCode | Claude Code / Codex via MCP |
|---|---|---|
| Override `edit` | ✅ seamless | ❌ not possible |
| Auto tag after `read` | ✅ automatic | ❌ model must manage tags manually or re-read |
| Hashline patch language | ✅ | ✅ |
| Tag mismatch protection | ✅ | ✅ |

---

## What Not to Do

- **Do not try to make one npm package load in all three runtimes.** The plugin loading mechanisms are fundamentally incompatible.
- **Do not try to override Claude/Codex built-in `edit` through a plugin.** Neither platform exposes that capability.
- **Keep the adapter layer thin.** The core engine lives in `@oh-my-pi/hashline` — keep it pure and reusable.

---

## Summary

- **Current package:** OpenCode-only.
- **Core language:** portable via MCP.
- **Best strategy:** OpenCode native plugin + MCP server + agent-specific plugin directories for Claude Code and Codex.
