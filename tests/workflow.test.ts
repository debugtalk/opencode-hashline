import { describe, it, expect } from "vitest";
import * as path from "node:path";
import * as fs from "node:fs/promises";
import { createHashlineEditTool } from "../src/tool-edit";
import { InMemorySnapshotStore } from "../src/core/snapshots";
import { computeFileHash } from "../src/core/format";
import type { ToolContext } from "../src/opencode-plugin";
import {
	createCtx,
	recordSnapshot,
	makeFile,
	formatHeader,
	formatReplace,
	formatInsertAfter,
	formatDelete,
	parseAndApply,
} from "./helpers";

// ═══════════════════════════════════════════════════════════════════
// H: Real-world Workflows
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

describe("H1 - Chained refactoring: 3 rounds of read→edit→edit", () => {
	it("completes 3 consecutive edits with tag refresh each round", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-refactor.ts");
		const original = [
			"function greet(name: string) {",
			"  const msg = 'Hello ' + name;",
			"  console.log(msg);",
			"}",
			"greet('world');",
		].join("\n");

		await fs.writeFile(tmpFile, original, "utf-8");
		let tag = computeFileHash(original);
		store.record(path.resolve(tmpFile), original);

		try {
			// Round 1: replace console.log with return
			const r1 = await tool.execute(
				{ input: `[${tmpFile}#${tag}]\nreplace 3..3:\n+  return msg;` },
				makeCtx(),
			);
			expect(typeof r1).toBe("string");

			const m1 = (r1 as string).match(/\[.*#([0-9A-F]{4})\]/);
			expect(m1).not.toBeNull();
			tag = m1![1];

			// Round 2: insert type annotation
			const r2 = await tool.execute(
				{ input: `[${tmpFile}#${tag}]\nreplace 1..1:\n+function greet(name: string): string {` },
				makeCtx(),
			);
			expect(typeof r2).toBe("string");

			const m2 = (r2 as string).match(/\[.*#([0-9A-F]{4})\]/);
			expect(m2).not.toBeNull();
			tag = m2![1];

			// Round 3: add JSDoc comment at head
			const r3 = await tool.execute(
				{ input: `[${tmpFile}#${tag}]\ninsert head:\n+/** Greets a person by name */` },
				makeCtx(),
			);
			expect(typeof r3).toBe("string");
			expect(r3 as string).toContain("updated");

			const final = await fs.readFile(tmpFile, "utf-8");
			expect(final).toContain("/** Greets a person by name */");
			expect(final).toContain(": string {");
			expect(final).toContain("return msg;");
			expect(final).not.toContain("console.log");
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});

describe("H2 - Concurrent conflict simulation", () => {
	it("rejects Agent A edit after Agent B modified the file", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-concurrent.ts");
		const original = "const x = 1;\nconst y = 2;\n";
		await fs.writeFile(tmpFile, original, "utf-8");

		// Agent A reads
		const tagA = computeFileHash(original);
		store.record(path.resolve(tmpFile), original);

		// Agent B edits (external modification)
		await fs.writeFile(tmpFile, "const x = 10;\nconst y = 2;\n", "utf-8");

		// Agent A tries to edit with old tag
		try {
			const result = await tool.execute(
				{ input: `[${tmpFile}#${tagA}]\nreplace 2..2:\n+const y = 3;` },
				makeCtx(),
			);

			expect(typeof result).toBe("string");
			expect(result as string).toMatch(/mismatch|changed|re-read/i);
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});

	it("Agent B edit followed by Agent A re-read + fresh tag succeeds", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpFile = path.join(process.cwd(), "tests", ".tmp-concurrent2.ts");
		const original = "const x = 1;\nconst y = 2;\n";
		await fs.writeFile(tmpFile, original, "utf-8");

		try {
			// Agent A reads
			const tagA = computeFileHash(original);
			store.record(path.resolve(tmpFile), original);

			// Agent B edits
			const updated = "const x = 1;\nconst y = 42;\n";
			await fs.writeFile(tmpFile, updated, "utf-8");

			// Agent A's stale edit is rejected
			const r1 = await tool.execute(
				{ input: `[${tmpFile}#${tagA}]\nreplace 1..1:\n+const x = 2;` },
				makeCtx(),
			);
			expect(r1 as string).toMatch(/mismatch|changed|re-read/i);

			// Agent A re-reads: record current snapshot with fresh tag
			const newTag = computeFileHash(updated);
			store.record(path.resolve(tmpFile), updated);

			// Now edit with the FRESH tag (not tagA) should succeed
			const r2 = await tool.execute(
				{ input: `[${tmpFile}#${newTag}]\nreplace 1..1:\n+const x = 2;` },
				makeCtx(),
			);
			expect(typeof r2).toBe("string");
			expect(r2 as string).toContain("updated");

			const final = await fs.readFile(tmpFile, "utf-8");
			expect(final).toBe("const x = 2;\nconst y = 42;\n");
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});

describe("H3 - Multi-file batch refactor (all-or-nothing)", () => {
	it("edits 3 files atomically", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const files: Record<string, string> = {
			"a.ts": "export const a = 1;\n",
			"b.ts": "export const b = 2;\n",
			"c.ts": "export const c = 3;\n",
		};

		const tmpDir = path.join(process.cwd(), "tests", ".tmp-multifile");
		await fs.mkdir(tmpDir, { recursive: true });

		try {
			for (const [name, content] of Object.entries(files)) {
				const fp = path.join(tmpDir, name);
				await fs.writeFile(fp, content, "utf-8");
				const tag = computeFileHash(content);
				store.record(path.resolve(fp), content);
			}

			const patch = [
				formatHeader(path.join(tmpDir, "a.ts"), computeFileHash(files["a.ts"])),
				formatReplace(1, 1, ["export const a = 100;"]),
				"",
				formatHeader(path.join(tmpDir, "b.ts"), computeFileHash(files["b.ts"])),
				formatReplace(1, 1, ["export const b = 200;"]),
				"",
				formatHeader(path.join(tmpDir, "c.ts"), computeFileHash(files["c.ts"])),
				formatReplace(1, 1, ["export const c = 300;"]),
			].join("\n");

			const result = await tool.execute({ input: patch }, makeCtx());
			expect(typeof result).toBe("string");

			// Verify all files
			expect(await fs.readFile(path.join(tmpDir, "a.ts"), "utf-8")).toBe(
				"export const a = 100;\n",
			);
			expect(await fs.readFile(path.join(tmpDir, "b.ts"), "utf-8")).toBe(
				"export const b = 200;\n",
			);
			expect(await fs.readFile(path.join(tmpDir, "c.ts"), "utf-8")).toBe(
				"export const c = 300;\n",
			);
		} finally {
			await fs.rm(tmpDir, { recursive: true, force: true });
		}
	});

	it("all-or-nothing: one invalid file fails the whole batch", async () => {
		const store = new InMemorySnapshotStore();
		const tool = createHashlineEditTool(() => store);

		const tmpDir = path.join(process.cwd(), "tests", ".tmp-batch-fail");
		await fs.mkdir(tmpDir, { recursive: true });

		const fileAPath = path.join(tmpDir, "a.ts");
		const contentA = "const a = 1;\n";
		await fs.writeFile(fileAPath, contentA, "utf-8");
		const tagA = computeFileHash(contentA);
		store.record(path.resolve(fileAPath), contentA);

		try {
			// File b doesn't exist → should fail before writing anything
			const patch = [
				formatHeader(fileAPath, tagA),
				formatReplace(1, 1, ["const a = 2;"]),
				"",
				formatHeader(path.join(tmpDir, "nonexistent.ts"), "FFFF"),
				formatReplace(1, 1, ["x"]),
			].join("\n");

			const result = await tool.execute({ input: patch }, makeCtx());
			expect(typeof result).toBe("string");

			// The multi-section batcher preflights all sections before any write.
			// If file b doesn't exist or tag mismatch, the whole batch fails.
			// File a should NOT have been modified.
			const fileAContent = await fs.readFile(fileAPath, "utf-8");
			expect(fileAContent).toBe(contentA);
		} finally {
			await fs.rm(tmpDir, { recursive: true, force: true });
		}
	});
});
