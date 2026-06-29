import { describe, it, expect } from "bun:test";
import {
	createCtx,
	recordSnapshot,
	makeFile,
	formatHeader,
	formatReplace,
	formatDelete,
	formatInsertBefore,
	formatInsertAfter,
	formatInsertHead,
	formatInsertTail,
	parseAndApply,
} from "./helpers";

// ═══════════════════════════════════════════════════════════════════
// A: Basic Edit Operations
// ═══════════════════════════════════════════════════════════════════

describe("A1 - Replace single line", () => {
	it("replaces line 2 and leaves other lines unchanged", async () => {
		const content = makeFile(["line 1", "line 2", "line 3", "line 4"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["replaced line"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections).toHaveLength(1);
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].after).toBe(
			makeFile(["line 1", "replaced line", "line 3", "line 4"]),
		);
	});
});

describe("A2 - Replace multiple lines", () => {
	it("replaces lines 2-4 with body having different length", async () => {
		const content = makeFile(["line 1", "line 2", "line 3", "line 4", "line 5"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 4, ["alpha", "beta", "gamma"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(
			makeFile(["line 1", "alpha", "beta", "gamma", "line 5"]),
		);
	});

	it("replaces 1 line with 3 lines (body longer than range)", async () => {
		const content = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["x", "y", "z"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["a", "x", "y", "z", "c"]));
	});
});

describe("A3 - Delete line range", () => {
	it("deletes lines 3-5", async () => {
		const content = makeFile(["1", "2", "3", "4", "5", "6"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatDelete(3, 5),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["1", "2", "6"]));
	});

	it("deletes a single line", async () => {
		const content = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatDelete(2),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["a", "c"]));
	});
});

describe("A4 - Insert before anchor", () => {
	it("inserts body before line 3", async () => {
		const content = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatInsertBefore(3, ["x", "y"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["a", "b", "x", "y", "c"]));
	});
});

describe("A5 - Insert after anchor", () => {
	it("inserts body after line 2", async () => {
		const content = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatInsertAfter(2, ["x", "y"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["a", "b", "x", "y", "c"]));
	});
});

describe("A6 - Insert head and tail", () => {
	it("inserts at file start", async () => {
		const content = makeFile(["a", "b"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatInsertHead(["header"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["header", "a", "b"]));
	});

	it("inserts at file end", async () => {
		const content = makeFile(["a", "b"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatInsertTail(["footer"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["a", "b", "footer"]));
	});

	it("inserts head and tail in the same patch", async () => {
		const content = makeFile(["a", "b"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatInsertHead(["head"]),
			formatInsertTail(["tail"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(makeFile(["head", "a", "b", "tail"]));
	});
});

// ═══════════════════════════════════════════════════════════════════
// D: Multi-hunk & Multi-file
// ═══════════════════════════════════════════════════════════════════

describe("D1 - Single file, multiple non-adjacent hunks", () => {
	it("applies 3 independent hunks using original line numbers", async () => {
		const content = makeFile(["1:first", "2:second", "3:third", "4:fourth", "5:fifth"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["2:MODIFIED"]),
			formatDelete(4),
			formatInsertAfter(1, ["1.5:inserted"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe(
			makeFile(["1:first", "1.5:inserted", "2:MODIFIED", "3:third", "5:fifth"]),
		);
	});
});

describe("D2 - Multiple file sections", () => {
	it("edits two files atomically", async () => {
		const content1 = makeFile(["a1", "a2", "a3"]);
		const content2 = makeFile(["b1", "b2", "b3"]);
		const ctx = createCtx({ "file-a.ts": content1, "file-b.ts": content2 });
		const tagA = recordSnapshot(ctx, "file-a.ts");
		const tagB = recordSnapshot(ctx, "file-b.ts");

		const input = [
			formatHeader("file-a.ts", tagA),
			formatReplace(3, 3, ["a3-edited"]),
			"",
			formatHeader("file-b.ts", tagB),
			formatReplace(1, 1, ["b1-edited"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections).toHaveLength(2);
		expect(result.sections[0].path).toBe("file-a.ts");
		expect(result.sections[1].path).toBe("file-b.ts");
		expect(ctx.fs.get("file-a.ts")).toBe(makeFile(["a1", "a2", "a3-edited"]));
		expect(ctx.fs.get("file-b.ts")).toBe(makeFile(["b1-edited", "b2", "b3"]));
	});
});

describe("D3 - Same-path sections merged", () => {
	it("merges consecutive sections for the same file", async () => {
		const content = makeFile(["aaa", "bbb", "ccc"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(1, 1, ["AAA"]),
			formatHeader("test.ts", tag),
			formatReplace(3, 3, ["CCC"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections).toHaveLength(1);
		expect(result.sections[0].after).toBe(makeFile(["AAA", "bbb", "CCC"]));
	});
});

// ═══════════════════════════════════════════════════════════════════
// E: Error Handling
// ═══════════════════════════════════════════════════════════════════

describe("E1 - Line number out of bounds", () => {
	it("rejects when range exceeds file length", async () => {
		const content = makeFile(["1", "2", "3"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(100, 200, ["x"]),
		].join("\n");

		await expect(parseAndApply(ctx, input)).rejects.toThrow(/does not exist/);
	});
});

describe("E2 - Empty insert body rejected", () => {
	it("throws when insert after has no body", async () => {
		const content = makeFile(["1", "2", "3"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			"INS.POST 2:",
			"",
			formatInsertTail(["tail"]),
		].join("\n");

		await expect(parseAndApply(ctx, input)).rejects.toThrow();
	});
});

describe("E3 - Delete with body rows rejected", () => {
	it("throws when delete is followed by +body", async () => {
		const content = makeFile(["1", "2", "3"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			"DEL 2.=3",
			"+surprise",
		].join("\n");

		await expect(parseAndApply(ctx, input)).rejects.toThrow(/does not take body|delete/i);
	});
});

describe("E4 - Minus rows rejected", () => {
	it("throws when body contains -old content", async () => {
		const content = makeFile(["const x = 1;"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			"SWAP 1.=1:",
			"-const x = 1;",
			"+const x = 2;",
		].join("\n");

		await expect(parseAndApply(ctx, input)).rejects.toThrow();
	});
});

describe("E5 - Unified diff contamination", () => {
	it("rejects @@ hunk headers", async () => {
		const ctx = createCtx({ "test.ts": "line\n" });
		recordSnapshot(ctx, "test.ts");

		// Patch.parse throws synchronously; wrap in async to standardize.
		await expect(
			(async () => parseAndApply(ctx, "@@ -1,1 +1,1 @@\n test\n"))(),
		).rejects.toThrow(/unified-diff/);
	});
});

describe("E6 - apply_patch contamination", () => {
	it("handles apply_patch sentinel lines", async () => {
		const content = makeFile(["const x = 1;", "const y = 2;"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			"*** Update File:test.ts",
			formatReplace(1, 1, ["const x = 42;"]),
		].join("\n");

		await expect(parseAndApply(ctx, input)).rejects.toThrow(/apply_patch|input header/);
	});
});
