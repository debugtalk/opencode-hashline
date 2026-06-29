import * as fs from "node:fs/promises";
import * as path from "node:path";
import { InMemorySnapshotStore, normalizeToLF, stripBom } from "@oh-my-pi/hashline";

export async function recordFileSnapshot(
	store: InMemorySnapshotStore,
	filePath: string,
	worktree: string,
): Promise<string | null> {
	const absolutePath = path.resolve(worktree, filePath);
	try {
		const raw = await fs.readFile(absolutePath, "utf-8");
		const { text } = stripBom(raw);
		const normalized = normalizeToLF(text);
		return store.record(absolutePath, normalized);
	} catch {
		return null;
	}
}


