import { describe, it, expect, vi, beforeEach } from "vitest";
import * as fs from "node:fs/promises";
import * as path from "node:path";
import { createReadHook, type HookContext } from "../src/hook-read";
import { InMemorySnapshotStore } from "../src/core/snapshots";
import { computeFileHash } from "../src/core/format";

// ═══════════════════════════════════════════════════════════════════
// C: Read Hook Injection
// ═══════════════════════════════════════════════════════════════════

function createTestCtx(store: InMemorySnapshotStore): {
	hook: ReturnType<typeof createReadHook>;
	store: InMemorySnapshotStore;
} {
	const hook = createReadHook({ getStore: () => store });
	return { hook, store };
}

describe("C1 - Normal file read: tag injected at output top", () => {
	it("injects [path#TAG] header into read output", async () => {
		const store = new InMemorySnapshotStore();
		const { hook } = createTestCtx(store);

		const tmpFile = path.join(
			process.cwd(),
			"tests",
			".tmp-read-hook-test.txt",
		);
		await fs.writeFile(tmpFile, "hello world\n", "utf-8");

		const output = { title: "", output: "hello world\n", metadata: {} };

		try {
			await hook(
				{
					tool: "read",
					sessionID: "test",
					callID: "c1",
					args: { filePath: tmpFile },
				},
				output,
			);

			expect(output.output).toMatch(/^\[.*#([0-9A-F]{4})\]\n/);
			expect(output.output).toContain("hello world");
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});

	it("records snapshot in store after read", async () => {
		const store = new InMemorySnapshotStore();
		const { hook } = createTestCtx(store);

		const tmpFile = path.join(
			process.cwd(),
			"tests",
			".tmp-read-hook-test2.txt",
		);
		const content = "line1\nline2\n";
		await fs.writeFile(tmpFile, content, "utf-8");

		try {
			await hook(
				{
					tool: "read",
					sessionID: "test",
					callID: "c2",
					args: { filePath: tmpFile },
				},
				{ title: "", output: content, metadata: {} },
			);

			const head = store.head(path.resolve(tmpFile));
			expect(head).not.toBeNull();
			expect(head!.hash).toBe(computeFileHash(content));
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});

describe("C2 - Non-existent file: no tag injected", () => {
	it("does not inject a tag for missing files", async () => {
		const store = new InMemorySnapshotStore();
		const { hook } = createTestCtx(store);

		const output = {
			title: "",
			output: "File not found",
			metadata: {},
		};

		await hook(
			{
				tool: "read",
				sessionID: "test",
				callID: "c3",
				args: { filePath: "/nonexistent/file.txt" },
			},
			output,
		);

		expect(output.output).toBe("File not found");
		expect(output.output).not.toContain("[");
	});

	it("skips injection when tool is not read", async () => {
		const store = new InMemorySnapshotStore();
		const { hook } = createTestCtx(store);

		const output = {
			title: "",
			output: "grep result",
			metadata: {},
		};

		await hook(
			{
				tool: "search",
				sessionID: "test",
				callID: "c4",
				args: { filePath: "some-file.txt" },
			},
			output,
		);

		expect(output.output).toBe("grep result");
	});

	it("skips injection when no filePath or path in args", async () => {
		const store = new InMemorySnapshotStore();
		const { hook } = createTestCtx(store);

		const output = {
			title: "",
			output: "some output",
			metadata: {},
		};

		await hook(
			{
				tool: "read",
				sessionID: "test",
				callID: "c5",
				args: {},
			},
			output,
		);

		expect(output.output).toBe("some output");
	});
});

describe("C3 - Large file (>4MB): no tag, fallback", () => {
	it("skips snapshot for large files", async () => {
		const store = new InMemorySnapshotStore();
		const { hook } = createTestCtx(store);

		const tmpFile = path.join(
			process.cwd(),
			"tests",
			".tmp-large-test.txt",
		);

		// Create a file > 4MB
		const mb4 = 5 * 1024 * 1024;
		const content = "x".repeat(mb4);
		await fs.writeFile(tmpFile, content, "utf-8");

		const output = { title: "", output: content, metadata: {} };

		try {
			await hook(
				{
					tool: "read",
					sessionID: "test",
					callID: "c6",
					args: { filePath: tmpFile },
				},
				output,
			);

			// Should not inject a tag for >4MB file
			expect(output.output).toBe(content);
			expect(output.output).not.toMatch(/^\[.*#/);
		} finally {
			await fs.unlink(tmpFile).catch(() => {});
		}
	});
});
