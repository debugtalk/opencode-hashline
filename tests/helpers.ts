import { InMemoryFilesystem } from "../src/core/fs";
import { Patch } from "../src/core/input";
import { Patcher } from "../src/core/patcher";
import { InMemorySnapshotStore } from "../src/core/snapshots";
import { computeFileHash } from "../src/core/format";
import { normalizeToLF, stripBom } from "../src/core/normalize";

export interface TestContext {
	fs: InMemoryFilesystem;
	store: InMemorySnapshotStore;
	patcher: Patcher;
}

export function createCtx(files: Record<string, string> = {}): TestContext {
	const fs = new InMemoryFilesystem();
	for (const [filePath, content] of Object.entries(files)) {
		fs.set(filePath, content);
	}
	const store = new InMemorySnapshotStore();
	const patcher = new Patcher({ fs, snapshots: store });
	return { fs, store, patcher };
}

export function recordSnapshot(
	ctx: TestContext,
	filePath: string,
	content?: string,
): string {
	const raw = content ?? ctx.fs.get(filePath);
	if (raw === undefined) throw new Error(`file not found: ${filePath}`);
	const { text } = stripBom(raw);
	const normalized = normalizeToLF(text);
	// InMemoryFilesystem.canonicalPath returns the path as-is (identity)
	const canonical = ctx.fs.canonicalPath(filePath);
	return ctx.store.record(canonical, normalized);
}

export function readTag(content: string): string {
	return computeFileHash(content);
}

export function parseAndApply(ctx: TestContext, input: string) {
	const patch = Patch.parse(input, { cwd: process.cwd() });
	return ctx.patcher.apply(patch);
}

export function makeFile(lines: string[]): string {
	return lines.join("\n");
}

export function formatHeader(filePath: string, tag: string): string {
	return `[${filePath}#${tag}]`;
}

export function formatReplace(start: number, end: number, body: string[]): string {
	const rangeLine = `replace ${start}..${end}:`;
	return [rangeLine, ...body.map((b) => `+${b}`)].join("\n");
}

export function formatDelete(start: number, end?: number): string {
	return end !== undefined && end !== start
		? `delete ${start}..${end}`
		: `delete ${start}`;
}

export function formatInsertBefore(line: number, body: string[]): string {
	return [`insert before ${line}:`, ...body.map((b) => `+${b}`)].join("\n");
}

export function formatInsertAfter(line: number, body: string[]): string {
	return [`insert after ${line}:`, ...body.map((b) => `+${b}`)].join("\n");
}

export function formatInsertHead(body: string[]): string {
	return [`insert head:`, ...body.map((b) => `+${b}`)].join("\n");
}

export function formatInsertTail(body: string[]): string {
	return [`insert tail:`, ...body.map((b) => `+${b}`)].join("\n");
}
