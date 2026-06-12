import * as fs from "node:fs/promises";
import * as path from "node:path";
import { InMemorySnapshotStore } from "./core/snapshots";
import { computeFileHash } from "./core/format";
import { normalizeToLF, stripBom } from "./core/normalize";

const SNAPSHOT_MAX_BYTES = 4 * 1024 * 1024;

export async function recordFileSnapshot(
	store: InMemorySnapshotStore,
	filePath: string,
	worktree: string,
): Promise<string | null> {
	const absolutePath = path.resolve(worktree, filePath);
	try {
		const stat = await fs.stat(absolutePath);
		if (stat.size > SNAPSHOT_MAX_BYTES) return null;
		const raw = await fs.readFile(absolutePath, "utf-8");
		const { text } = stripBom(raw);
		const normalized = normalizeToLF(text);
		return store.record(absolutePath, normalized);
	} catch {
		return null;
	}
}

export function computeTag(text: string): string {
	return computeFileHash(text);
}
