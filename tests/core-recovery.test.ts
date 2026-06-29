import { describe, it, expect } from "bun:test";
import {
	createCtx,
	recordSnapshot,
	makeFile,
	formatHeader,
	formatReplace,
	formatInsertHead,
	formatInsertTail,
	formatDelete,
	parseAndApply,
} from "./helpers";

// ═══════════════════════════════════════════════════════════════════
// F: Recovery & Drift
// ═══════════════════════════════════════════════════════════════════

describe("F1 - External write: 3-way merge recovery", () => {
	it("recovers when an unrelated line changes externally (far from edit)", async () => {
		// Use enough lines so the external change falls outside the
		// structured-patch context (context:3) of the edit target
		const original = makeFile([
			"L1",
			"L2",
			"L3",
			"L4",
			"L5",
			"L6",
			"L7",
			"L8",
			"L9",
			"L10 - WILL BE EXTERNALLY CHANGED",
		]);
		const ctx = createCtx({ "test.ts": original });
		const tag = recordSnapshot(ctx, "test.ts");

		// External modification: change line 10 (far from line 2)
		const modified = makeFile([
			"L1",
			"L2",
			"L3",
			"L4",
			"L5",
			"L6",
			"L7",
			"L8",
			"L9",
			"L10 - EXTERNALLY MODIFIED",
		]);
		ctx.fs.set("test.ts", modified);

		// Edit targets line 2 (context lines are 1, 3, 4, 5, 6 — all unchanged)
		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["L2 - EDITED"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		// Recovery via 3-way merge should succeed
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].after).toContain("L2 - EDITED");
		expect(result.sections[0].after).toContain("L10 - EXTERNALLY MODIFIED");
		expect(result.sections[0].warnings.length).toBeGreaterThan(0);
	});
});

describe("F2 - Unrecoverable drift: anchor line no longer exists", () => {
	it("rejects when the anchor line is missing from current file", async () => {
		const original = makeFile([
			"line 1",
			"line 2",
			"line 3",
		]);
		const ctx = createCtx({ "test.ts": original });
		const tag = recordSnapshot(ctx, "test.ts");

		// External: completely rewrite the file
		const modified = makeFile([
			"completely",
			"different",
			"content",
			"here",
		]);
		ctx.fs.set("test.ts", modified);

		const input = [
			formatHeader("test.ts", tag),
			formatReplace(2, 2, ["edited"]),
		].join("\n");

		await expect(
			(async () => parseAndApply(ctx, input))(),
		).rejects.toThrow(/rejected|mismatch|changed|not from this session/i);
	});
});

describe("F3 - Head/tail insert with stale tag: position-stable", () => {
	it("succeeds with insert head even when file drifted", async () => {
		const original = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": original });
		const tag = recordSnapshot(ctx, "test.ts");

		// External modification
		const modified = makeFile(["a-modified", "b", "c"]);
		ctx.fs.set("test.ts", modified);

		const input = [
			formatHeader("test.ts", tag),
			formatInsertHead(["# NEW HEADER"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].after.startsWith("# NEW HEADER")).toBe(true);
		expect(result.sections[0].after).toContain("a-modified");
		// Should have drift warning
		expect(result.sections[0].warnings.length).toBeGreaterThan(0);
	});

	it("succeeds with insert tail even when file drifted", async () => {
		const original = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "test.ts": original });
		const tag = recordSnapshot(ctx, "test.ts");

		const modified = makeFile(["a", "b", "c-modified"]);
		ctx.fs.set("test.ts", modified);

		const input = [
			formatHeader("test.ts", tag),
			formatInsertTail(["# FOOTER"]),
		].join("\n");

		const result = await parseAndApply(ctx, input);
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].after.endsWith("# FOOTER")).toBe(true);
	});
});

describe("F - Additional recovery edge cases", () => {
	it("re-apply edit with refreshed tag after previous edit succeeds", async () => {
		const content = makeFile(["alpha", "beta"]);
		const ctx = createCtx({ "test.ts": content });
		const tag1 = recordSnapshot(ctx, "test.ts");

		// First edit
		const r1 = await parseAndApply(ctx, [
			formatHeader("test.ts", tag1),
			formatReplace(1, 1, ["alpha-v2"]),
		].join("\n"));
		const tag2 = r1.sections[0].fileHash;

		// Use old tag1 — file has changed. Session-chain recovery may succeed
		// if line counts match and anchor content is unchanged (line 2 = "beta").
		const recoveryResult = await parseAndApply(ctx, [
			formatHeader("test.ts", tag1),
			formatDelete(2),
		].join("\n"));
		expect(recoveryResult.sections[0].op).toBe("update");
		expect(recoveryResult.sections[0].warnings.length).toBeGreaterThan(0);

		// The recovery changed the file again. tag2 is now also stale.
		// But the recovery's return includes a new tag — that one should work.
		const tag3 = recoveryResult.sections[0].fileHash;
		const r3 = await parseAndApply(ctx, [
			formatHeader("test.ts", tag3),
			formatDelete(1),
		].join("\n"));
		expect(r3.sections[0].op).toBe("update");
	});
});
