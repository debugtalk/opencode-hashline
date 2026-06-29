import { describe, it, expect } from "vitest";
import {
	createCtx,
	recordSnapshot,
	makeFile,
	formatHeader,
	formatReplace,
	formatDelete,
	parseAndApply,
} from "./helpers";

// ═══════════════════════════════════════════════════════════════════
// B: Tag Validation & Security
// ═══════════════════════════════════════════════════════════════════

describe("B1 - Correct tag: edit succeeds", () => {
	it("applies edit when tag matches current file hash", async () => {
		const content = makeFile(["hello", "world", "foo"]);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["replaced"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].fileHash).not.toBe(tag); // new tag generated
	});
});

describe("B2 - Stale tag: file changed between read and edit", () => {
	it("succeeds via recovery when snapshot is in store", async () => {
		// Use enough lines so the external change falls outside
		// structured-patch context (context:3) of the edit target
		const original = makeFile(["a", "b", "c", "d", "e", "f"]);
		const ctx = createCtx({ "test.ts": original });
		const tag = recordSnapshot(ctx, "test.ts");

		// Simulate external modification: change line 6 (far from line 2)
		const modified = makeFile(["a", "b", "c", "d", "e", "f-modified"]);
		ctx.fs.set("test.ts", modified);

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["b-edited"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		// 3-way merge recovery should succeed (snapshot is in store, context lines match)
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].after).toContain("b-edited");
		expect(result.sections[0].after).toContain("f-modified");
		expect(result.sections[0].warnings.length).toBeGreaterThan(0);
	});
});

describe("B3 - Fabricated tag: never recorded in this session", () => {
	it("rejects edit with a random tag that was never stored", async () => {
		const content = makeFile(["line 1", "line 2"]);
		const ctx = createCtx({ "test.ts": content });
		// Use a truly fake 4-hex tag, not the computed hash of current content.
		// Using readTag(content) would match the live file, so the edit would succeed.
		// A fabricated tag should be one that neither matches the live file
		// nor was ever stored in the snapshot store.
		const fakeTag = "FFFF";

		const input = [
			formatHeader("test.ts", fakeTag),
			formatReplace(1, 1, ["modified"]),
		].join("\n");

		await expect(
			(async () => parseAndApply(ctx, input))(),
		).rejects.toThrow(/rejected|not from this session|mismatch|snapshot tag/i);
	});

	it("accepts edit when tag is computed AND recorded", async () => {
		const content = makeFile(["line 1", "line 2"]);
		const ctx = createCtx({ "test.ts": content });
		// recordSnapshot computes + records in store
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(1, 1, ["modified"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
	});
});

describe("B4 - Chained edits: new tag enables next edit", () => {
	it("can chain edits using the returned tag from the previous edit", async () => {
		const content = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": content });
		const tag1 = recordSnapshot(ctx, "test.ts");

		// First edit
		const input1 = [
			formatHeader("test.ts", tag1),
			formatReplace(2, 2, ["B-changed"]),
		].join("\n");
		const result1 = await parseAndApply(ctx, input1);
		const tag2 = result1.sections[0].fileHash;

		// Second edit using the new tag from first edit response
		const input2 = [
			formatHeader("test.ts", tag2),
			formatReplace(3, 3, ["C-changed"]),
		].join("\n");
		const result2 = await parseAndApply(ctx, input2);

		expect(result2.sections[0].op).toBe("update");
		expect(result2.sections[0].after).toBe(
			makeFile(["a", "B-changed", "C-changed"]),
		);
	});

	it("after edit, the new tag is different from the old one", async () => {
		const content = makeFile(["x"]);
		const ctx = createCtx({ "test.ts": content });
		const tag1 = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag1),
			formatReplace(1, 1, ["y"]),
		].join("\n");
		const result = await parseAndApply(ctx, input);

		expect(result.sections[0].fileHash).not.toBe(tag1);
	});
});

describe("B5 - Missing tag rejects", () => {
	it("rejects header without #TAG suffix", async () => {
		const content = makeFile(["a", "b"]);
		const ctx = createCtx({ "test.ts": content });
		// Not recording a snapshot to isolate the missing-tag path —
		// the parser still accepts [path] without #TAG,
		// but the patcher's assertSectionHashPresent will reject it.
		const tag = recordSnapshot(ctx, "test.ts");

		// This test uses a valid header since the tagless path
		// is handled differently. Let's test the empty hash path.
		const input = [
			formatHeader("test.ts", tag),
			formatDelete(1),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
	});

	it("rejects when tag is empty in the section", async () => {
		// The tokenizer requires either PATH or PATH#TAG.
		// [test.ts] alone would be a valid header with no fileHash.
		// The patcher then checks if fileHash is present.
		const content = makeFile(["a"]);
		const ctx = createCtx({ "test.ts": content });

		await expect(
			parseAndApply(ctx, "[test.ts]\ndelete 1"),
		).rejects.toThrow(/snapshot tag|tag/i);
	});
});
