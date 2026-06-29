import { describe, it, expect } from "bun:test";
import {
	createCtx,
	recordSnapshot,
	makeFile,
	formatHeader,
	formatReplace,
	parseAndApply,
} from "./helpers";

// ═══════════════════════════════════════════════════════════════════
// G: Line Endings & Encoding
// ═══════════════════════════════════════════════════════════════════

describe("G1 - CRLF files preserved after edit", () => {
	it("preserves CRLF line endings", async () => {
		const content = "line1\r\nline2\r\nline3\r\n";
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["line2-EDITED"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
		// written text (persisted) should have CRLF
		expect(result.sections[0].persisted).toBe(
			"line1\r\nline2-EDITED\r\nline3\r\n",
		);
	});

	it("preserves pure LF line endings", async () => {
		const content = "line1\nline2\nline3\n";
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["line2-EDITED"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].persisted).toBe(
			"line1\nline2-EDITED\nline3\n",
		);
	});
});

describe("G2 - BOM files preserved", () => {
	it("preserves UTF-8 BOM after edit", async () => {
		const content = "\uFEFFline1\nline2\n";
		const ctx = createCtx({ "test.ts": content });
		// recordSnapshot normalizes (strips BOM, normalizes to LF) and records,
		// producing a tag that matches the normalized content the patcher will see.
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(1, 1, ["line1-EDITED"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		// BOM should still be in the persisted output
		expect(result.sections[0].persisted.startsWith("\uFEFF")).toBe(true);
		// Content should be updated
		expect(result.sections[0].persisted).toContain("line1-EDITED");
	});
});

describe("G3 - Trailing newline handling", () => {
	it("replacing last content line preserves trailing newline", async () => {
		const content = "a\nb\nc\n";
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(3, 3, ["c-edited"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].after).toBe("a\nb\nc-edited\n");
	});

	it("replacing last line in trailing-newline file works", async () => {
		const content = "x\ny\nz\n";
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(3, 3, ["z-final"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
	});
});
