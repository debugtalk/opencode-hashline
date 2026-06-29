import { describe, it, expect } from "bun:test";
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
import { computeFileHash } from "@oh-my-pi/hashline";

// ═══════════════════════════════════════════════════════════════════
// Baseline: simulate OpenCode built-in edit (exact-string match)
// and write (full-file rewrite) without hashline
// ═══════════════════════════════════════════════════════════════════

function builtinEdit(
	content: string,
	oldString: string,
	newString: string,
): { result: string; inputBytes: number; error?: string } {
	const inputBytes = oldString.length + newString.length;
	if (!content.includes(oldString)) {
		return { result: content, inputBytes, error: "String not found in file" };
	}
	return { result: content.replace(oldString, newString), inputBytes };
}

function fullFileWrite(
	_content: string,
	newContent: string,
): { result: string; inputBytes: number } {
	return { result: newContent, inputBytes: newContent.length };
}

function byteLen(s: string): number {
	return Buffer.byteLength(s, "utf-8");
}

interface Metrics {
	approach: string;
	inputBytes: number;
	correct: boolean;
	driftDetected: boolean;
	recovered: boolean;
	callsNeeded: number;
	error?: string;
}

// ═══════════════════════════════════════════════════════════════════
// T1: Input size — small file (10 lines), single line edit
// ═══════════════════════════════════════════════════════════════════

describe("T1 — Input size: single line edit in 10-line file", () => {
	it("hashline patch is compact regardless of file size", async () => {
		const lines = Array.from({ length: 10 }, (_, i) => `line ${i + 1}`);
		const content = makeFile(lines);
		const ctx = createCtx({ "test.ts": content });
		const tag = recordSnapshot(ctx, "test.ts");

		const patch = [
			formatHeader("test.ts", tag),
			formatReplace(5, 5, ["line 5 - EDITED"]),
		].join("\n");

		const result = await parseAndApply(ctx, patch);
		expect(result.sections[0].op).toBe("update");
		expect(result.sections[0].after).toContain("line 5 - EDITED");

		const hashlineBytes = byteLen(patch);
		const oldLine = "line 5";
		const newLine = "line 5 - EDITED";
		const builtinBytes = oldLine.length + newLine.length;
		const fullWriteBytes = byteLen(content.replace("line 5", "line 5 - EDITED"));

		console.log("  T1 Results:");
		console.log(`    hashline patch:  ${hashlineBytes} bytes`);
		console.log(`    builtin edit:   ${builtinBytes} bytes`);
		console.log(`    full file write: ${fullWriteBytes} bytes`);

		expect(hashlineBytes).toBeLessThan(fullWriteBytes);
	});
});

// ═══════════════════════════════════════════════════════════════════
// T2: Input size — large file (500 lines), single line edit
// ═══════════════════════════════════════════════════════════════════

describe("T2 — Input size: single line edit in 500-line file", () => {
	it("hashline patch stays constant while full-write scales with file size", async () => {
		const lines = Array.from({ length: 500 }, (_, i) => `const item${i} = ${i};`);
		const content = makeFile(lines);
		const ctx = createCtx({ "large.ts": content });
		const tag = recordSnapshot(ctx, "large.ts");

		const patch = [
			formatHeader("large.ts", tag),
			formatReplace(250, 250, ["const item250 = 99999;"]),
		].join("\n");

		const result = await parseAndApply(ctx, patch);
		expect(result.sections[0].op).toBe("update");

		const hashlineBytes = byteLen(patch);
		const oldLine = "const item250 = 250;";
		const newLine = "const item250 = 99999;";
		const builtinBytes = oldLine.length + newLine.length;
		const fullWriteBytes = byteLen(content.replace(oldLine, newLine));

		console.log("  T2 Results (500-line file):");
		console.log(`    hashline patch:  ${hashlineBytes} bytes`);
		console.log(`    builtin edit:    ${builtinBytes} bytes`);
		console.log(`    full file write: ${fullWriteBytes} bytes`);
		console.log(`    ratio (write/hashline): ${(fullWriteBytes / hashlineBytes).toFixed(1)}x`);

		expect(hashlineBytes).toBeLessThan(fullWriteBytes);
		expect(hashlineBytes).toBeLessThan(fullWriteBytes / 10);
	});
});

// ═══════════════════════════════════════════════════════════════════
// T3: Multi-hunk efficiency — 3 non-adjacent edits
// ═══════════════════════════════════════════════════════════════════

describe("T3 — Multi-hunk: 3 non-adjacent edits in one call", () => {
	it("hashline does 3 edits in 1 call; builtin needs 3 calls", async () => {
		const lines = Array.from({ length: 20 }, (_, i) => `function fn${i}() { return ${i}; }`);
		const content = makeFile(lines);
		const ctx = createCtx({ "multi.ts": content });
		const tag = recordSnapshot(ctx, "multi.ts");

		// Hashline: 3 hunks in one patch
		const patch = [
			formatHeader("multi.ts", tag),
			formatReplace(3, 3, ["function fn3() { return 30; }"]),
			formatReplace(10, 10, ["function fn10() { return 100; }"]),
			formatReplace(17, 17, ["function fn17() { return 170; }"]),
		].join("\n");

		const result = await parseAndApply(ctx, patch);
		expect(result.sections[0].op).toBe("update");

		const hashlineBytes = byteLen(patch);
		const hashlineCalls = 1;

		// Builtin: 3 separate calls, each with old+new string
		const builtinEdits = [
			["function fn3() { return 3; }", "function fn3() { return 30; }"],
			["function fn10() { return 10; }", "function fn10() { return 100; }"],
			["function fn17() { return 17; }", "function fn17() { return 170; }"],
		] as const;
		const builtinBytes = builtinEdits.reduce((sum, [old, cur]) => sum + old.length + cur.length, 0);
		const builtinCalls = 3;

		// Full write: entire file
		const fullWriteBytes = byteLen(result.sections[0].after);

		console.log("  T3 Results (3 hunks):");
		console.log(`    hashline:  ${hashlineBytes} bytes, ${hashlineCalls} call(s)`);
		console.log(`    builtin:   ${builtinBytes} bytes, ${builtinCalls} calls`);
		console.log(`    full write: ${fullWriteBytes} bytes, 1 call`);

		expect(hashlineCalls).toBe(1);
		expect(hashlineBytes).toBeLessThan(fullWriteBytes);
	});
});

// ═══════════════════════════════════════════════════════════════════
// T4: Drift detection — file changed between read and edit
// ═══════════════════════════════════════════════════════════════════

describe("T4 — Drift detection: file modified externally", () => {
	it("hashline rejects with actionable error; builtin silently applies or fails generically", async () => {
		const original = makeFile(["line 1", "line 2", "line 3", "line 4", "line 5"]);
		const ctx = createCtx({ "drift.ts": original });
		const tag = recordSnapshot(ctx, "drift.ts");

		// External modification: change line 3
		const drifted = makeFile(["line 1", "line 2", "line 3 - CHANGED", "line 4", "line 5"]);
		ctx.fs.set("drift.ts", drifted);

		// === Hashline approach ===
		let hashlineDetected = false;
		let hashlineError = "";
		try {
			await parseAndApply(ctx, [
				formatHeader("drift.ts", tag),
				formatReplace(5, 5, ["line 5 - EDITED"]),
			].join("\n"));
		} catch (e) {
			hashlineDetected = true;
			hashlineError = e instanceof Error ? e.message : String(e);
		}

		// === Builtin approach ===
		// The model read "line 5" and wants to replace it.
		// After drift, "line 5" still exists in the file, so builtin edit
		// would SILENTLY apply the edit — no drift detection at all.
		// Unless the edited line itself changed, in which case it fails
		// with a generic "string not found" error.
		let builtinDetected = false;
		const builtinResult = builtinEdit(drifted, "line 5", "line 5 - EDITED");
		if (builtinResult.error) {
			builtinDetected = true; // only detects if the exact string is gone
		}

		// === Builtin approach (target line changed) ===
		// If the model wanted to edit line 3 (which was externally changed):
		let builtinTargetChangedDetected = false;
		const builtinResult2 = builtinEdit(drifted, "line 3", "line 3 - EDITED");
		if (builtinResult2.error) {
			builtinTargetChangedDetected = true;
		}

		console.log("  T4 Results:");
		console.log(`    hashline drift detected:    ${hashlineDetected} (actionable error)`);
		console.log(`    builtin (untouched target): ${builtinDetected} (silently applies!)`);
		console.log(`    builtin (changed target):   ${builtinTargetChangedDetected} (generic "not found")`);
		console.log(`    hashline error preview:     ${hashlineError.slice(0, 80)}...`);

		expect(hashlineDetected).toBe(true);
		// Builtin does NOT detect drift when the target line is unchanged
		expect(builtinDetected).toBe(false);
	});
});

// ═══════════════════════════════════════════════════════════════════
// T5: Recovery — 3-way merge after external modification
// ═══════════════════════════════════════════════════════════════════

describe("T5 — Recovery: 3-way merge after drift", () => {
	it("hashline merges both changes; builtin cannot merge", async () => {
		// Use enough lines so external change is outside the patch context
		const original = makeFile([
			"L1", "L2", "L3", "L4", "L5",
			"L6", "L7", "L8", "L9", "L10 - ORIGINAL",
		]);
		const ctx = createCtx({ "recover.ts": original });
		const tag = recordSnapshot(ctx, "recover.ts");

		// External modification on line 10 (far from edit target)
		const drifted = makeFile([
			"L1", "L2", "L3", "L4", "L5",
			"L6", "L7", "L8", "L9", "L10 - EXTERNAL CHANGE",
		]);
		ctx.fs.set("recover.ts", drifted);

		// Hashline: edit line 2 with stale tag
		let hashlineRecovered = false;
		let hashlineMergedBoth = false;
		try {
			const result = await parseAndApply(ctx, [
				formatHeader("recover.ts", tag),
				formatReplace(2, 2, ["L2 - MY EDIT"]),
			].join("\n"));
			hashlineRecovered = true;
			hashlineMergedBoth =
				result.sections[0].after.includes("L2 - MY EDIT") &&
				result.sections[0].after.includes("L10 - EXTERNAL CHANGE");
		} catch {
			hashlineRecovered = false;
		}

		// Builtin: the model read "L2" and wants to replace it.
		// "L2" still exists in drifted file, so builtin applies it.
		// BUT: the model has NO awareness that line 10 changed.
		// If the model was also planning to edit line 10 based on its
		// stale read, it would overwrite the external change silently.
		const builtinResult = builtinEdit(drifted, "L2", "L2 - MY EDIT");
		const builtinCorrect = builtinResult.result.includes("L2 - MY EDIT");

		console.log("  T5 Results:");
		console.log(`    hashline recovery succeeded: ${hashlineRecovered}`);
		console.log(`    hashline merged both changes: ${hashlineMergedBoth}`);
		console.log(`    builtin applied edit:        ${builtinCorrect}`);
		console.log(`    builtin aware of external change: NO (blind overwrite risk)`);

		expect(hashlineRecovered).toBe(true);
		expect(hashlineMergedBoth).toBe(true);
	});
});

// ═══════════════════════════════════════════════════════════════════
// T6: Correctness — both approaches produce correct results (no drift)
// ═══════════════════════════════════════════════════════════════════

describe("T6 — Correctness: edit without drift", () => {
	it("both approaches produce identical correct results", async () => {
		const content = makeFile(["alpha", "beta", "gamma"]);
		const ctx = createCtx({ "correct.ts": content });
		const tag = recordSnapshot(ctx, "correct.ts");

		// Hashline
		const hashlineResult = await parseAndApply(ctx, [
			formatHeader("correct.ts", tag),
			formatReplace(2, 2, ["BETA"]),
		].join("\n"));
		const hashlineOutput = hashlineResult.sections[0].after;

		// Builtin
		const builtinOutput = builtinEdit(content, "beta", "BETA").result;

		console.log("  T6 Results:");
		console.log(`    hashline output: ${JSON.stringify(hashlineOutput)}`);
		console.log(`    builtin output:  ${JSON.stringify(builtinOutput)}`);
		console.log(`    identical:       ${hashlineOutput === builtinOutput}`);

		expect(hashlineOutput).toBe(builtinOutput);
		expect(hashlineOutput).toBe(makeFile(["alpha", "BETA", "gamma"]));
	});
});

// ═══════════════════════════════════════════════════════════════════
// T7: Token efficiency scaling — edit size vs file size
// ═══════════════════════════════════════════════════════════════════

describe("T7 — Scaling: edit input size vs file size", () => {
	it("hashline input stays constant; full-write scales linearly", async () => {
		const sizes = [10, 50, 100, 500, 1000];
		const results: { size: number; hashline: number; builtin: number; fullWrite: number }[] = [];

		for (const size of sizes) {
			const lines = Array.from({ length: size }, (_, i) => `const v${i} = ${i};`);
			const content = makeFile(lines);
			const ctx = createCtx({ [`scale-${size}.ts`]: content });
			const tag = recordSnapshot(ctx, `scale-${size}.ts`);

			const patch = [
				formatHeader(`scale-${size}.ts`, tag),
				formatReplace(Math.floor(size / 2), Math.floor(size / 2), [`const v${Math.floor(size / 2)} = 999;`]),
			].join("\n");

			const hashlineBytes = byteLen(patch);
			const oldLine = `const v${Math.floor(size / 2)} = ${Math.floor(size / 2)};`;
			const newLine = `const v${Math.floor(size / 2)} = 999;`;
			const builtinBytes = oldLine.length + newLine.length;
			const fullWriteBytes = byteLen(content.replace(oldLine, newLine));

			results.push({ size, hashline: hashlineBytes, builtin: builtinBytes, fullWrite: fullWriteBytes });
		}

		console.log("  T7 Results — Input size scaling:");
		console.log("  File lines | hashline | builtin | full-write | write/hash ratio");
		console.log("  -----------|----------|---------|------------|----------------");
		for (const r of results) {
			const ratio = (r.fullWrite / r.hashline).toFixed(1);
			console.log(
				`  ${String(r.size).padStart(10)} | ${String(r.hashline).padStart(8)} | ${String(r.builtin).padStart(7)} | ${String(r.fullWrite).padStart(10)} | ${ratio.padStart(5)}x`,
			);
		}

		// hashline input grows only with filename length, not file content
		const hashlineGrowth = results[4]!.hashline - results[0]!.hashline;
		const fullWriteGrowth = results[4]!.fullWrite - results[0]!.fullWrite;
		expect(hashlineGrowth).toBeLessThan(20); // < 20 bytes growth
		expect(fullWriteGrowth).toBeGreaterThan(results[0]!.fullWrite * 50);
	});
});

// ═══════════════════════════════════════════════════════════════════
// T8: Stale tag safety — fabricated/copy-pasted tag
// ═══════════════════════════════════════════════════════════════════

describe("T8 — Stale tag safety: fabricated tag rejected", () => {
	it("hashline rejects fabricated tags; builtin has no tag concept", async () => {
		const content = makeFile(["a", "b", "c"]);
		const ctx = createCtx({ "safe.ts": content });

		// Hashline with fabricated tag (not in store)
		let hashlineRejected = false;
		try {
			await parseAndApply(ctx, [
				formatHeader("safe.ts", "FFFF"),
				formatReplace(1, 1, ["x"]),
			].join("\n"));
		} catch {
			hashlineRejected = true;
		}

		// Builtin: no tag concept, edit applies if string matches
		const builtinResult = builtinEdit(content, "a", "x");
		const builtinApplied = !builtinResult.error;

		console.log("  T8 Results:");
		console.log(`    hashline rejects fabricated tag: ${hashlineRejected}`);
		console.log(`    builtin has no tag validation:   ${builtinApplied} (applies blindly)`);

		expect(hashlineRejected).toBe(true);
	});
});
