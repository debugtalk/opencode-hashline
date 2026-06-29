import { describe, it, expect } from "vitest";
import * as path from "node:path";
import { createHashlineEditTool } from "../src/tool-edit";
import { createSnapshotStore } from "../src/store";
import type { ToolContext } from "../src/opencode-plugin";
import { InMemorySnapshotStore } from "../src/core/snapshots";
import { computeFileHash } from "../src/core/format";
import * as fs from "node:fs/promises";

// ═══════════════════════════════════════════════════════════════════
// Edit Tool Integration Tests
// ═══════════════════════════════════════════════════════════════════

function makeCtx(worktree?: string): ToolContext {
	const cwd = worktree ?? process.cwd();
	return {
		sessionID: "test-session",
		messageID: "msg-1",
		agent: "test",
		directory: cwd,
		worktree: cwd,
		abort: new AbortController().signal,
		metadata: () => {},
	};
}

describe("Edit tool: basic operations", () => {
	it("replaces a single line in a real file on disk", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-edit-test.ts");
		const content = "line 1\nline 2\nline 3\n";
		await fs.writeFile(tmpFile, content, "utf-8");

		// Record snapshot (simulating a read that injected the tag)
		const tag = computeFileHash(content);
		store.record(path.resolve(tmpFile), content);

		try {
			const result = await tool.execute(
				{
					input: `[${tmpFile}#${tag}]\nreplace 2..2:\n+LINE 2 EDITED`,
				},
				makeCtx(),
			);

			expect(typeof result).toBe("string");
			expect(result as string).toContain("updated");
			// The output uses the relative path as authored in the header
			expect(result as string).toMatch(/\[.*#/); // new tag header

			// Verify file on disk
			const updated = await fs.readFile(tmpFile, "utf-8");
			expect(updated).toBe("line 1\nLINE 2 EDITED\nline 3\n");
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});

	it("rejects stale tag", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-stale-tag.ts");
		const original = "a\nb\nc\n";
		await fs.writeFile(tmpFile, original, "utf-8");

		const tag = computeFileHash(original);
		store.record(path.resolve(tmpFile), original);

		// External modification
		await fs.writeFile(tmpFile, "a-modified\nb\nc\n", "utf-8");

		try {
			const result = await tool.execute(
				{
					input: `[${tmpFile}#${tag}]\nreplace 3..3:\n+c-edited`,
				},
				makeCtx(),
			);

			expect(typeof result).toBe("string");
			expect(result as string).toMatch(/mismatch|changed|re-read/i);
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});

	it("returns parse error for invalid input", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const result = await tool.execute(
			{ input: "this is not a valid hashline input" },
			makeCtx(),
		);

		expect(typeof result).toBe("string");
		expect(result as string).toMatch(/parsing|input must begin/i);
	});

	it("returns missing tag error when no snapshot recorded", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-no-tag.ts");
		await fs.writeFile(tmpFile, "test\n", "utf-8");
		const tag = "ABCD"; // fake tag

		try {
			const result = await tool.execute(
				{
					input: `[${tmpFile}#${tag}]\nreplace 1..1:\n+updated`,
				},
				makeCtx(),
			);

			expect(typeof result).toBe("string");
			expect(result as string).toMatch(/not from this session|mismatch/i);
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});

describe("Edit tool: error handling", () => {
	it("returns error for line out of bounds", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-oob.ts");
		const content = "a\nb\n";
		await fs.writeFile(tmpFile, content, "utf-8");
		const tag = computeFileHash(content);
		store.record(path.resolve(tmpFile), content);

		try {
			const result = await tool.execute(
				{
					input: `[${tmpFile}#${tag}]\nreplace 100..100:\n+x`,
				},
				makeCtx(),
			);

			expect(typeof result).toBe("string");
			expect(result as string).toMatch(/does not exist|Error/i);
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});

	it("returns error for unified diff contamination", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const result = await tool.execute(
			{
				input: "@@ -1,1 +1,1 @@\n-old\n+new",
			},
			makeCtx(),
		);

		expect(typeof result).toBe("string");
		expect(result as string).toMatch(/unified-diff|input must begin|Error/i);
	});

	it("returns error for minus rows in body", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-minus.ts");
		const content = "const x = 1;\n";
		await fs.writeFile(tmpFile, content, "utf-8");
		const tag = computeFileHash(content);
		store.record(path.resolve(tmpFile), content);

		try {
			const result = await tool.execute(
				{
					input: `[${tmpFile}#${tag}]\nreplace 1..1:\n-const x = 1;\n+const x = 2;`,
				},
				makeCtx(),
			);

			expect(typeof result).toBe("string");
			expect(result as string).toMatch(/Error/i);
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});

describe("Edit tool: chained edits", () => {
	it("supports consecutive edits using returned tags", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-chained.ts");
		const content = "a\nb\nc\n";
		await fs.writeFile(tmpFile, content, "utf-8");
		const tag1 = computeFileHash(content);
		store.record(path.resolve(tmpFile), content);

		try {
			// First edit
			const r1 = await tool.execute(
				{ input: `[${tmpFile}#${tag1}]\nreplace 1..1:\n+A` },
				makeCtx(),
			);
			expect(typeof r1).toBe("string");

			// Extract new tag from response
			const tagMatch = (r1 as string).match(/\[.*#([0-9A-F]{4})\]/);
			expect(tagMatch).not.toBeNull();
			const tag2 = tagMatch![1];

			// Second edit
			const r2 = await tool.execute(
				{ input: `[${tmpFile}#${tag2}]\nreplace 3..3:\n+C` },
				makeCtx(),
			);
			expect(typeof r2).toBe("string");
			expect(r2 as string).toContain("updated");

			const final = await fs.readFile(tmpFile, "utf-8");
			expect(final).toBe("A\nb\nC\n");
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});
