import type { InMemorySnapshotStore } from "@oh-my-pi/hashline";
import { formatHashlineHeader } from "@oh-my-pi/hashline";
import { recordFileSnapshot } from "./read-snapshot";

export interface HookContext {
	getStore: () => InMemorySnapshotStore;
}

export function createReadHook(ctx: HookContext) {
	const { getStore } = ctx;

	return async (
		input: { tool: string; sessionID: string; callID: string; args: unknown },
		output: { title: string; output: string; metadata: unknown },
	) => {
		if (input.tool !== "read") return;

		const store = getStore();
		const args = (input.args ?? {}) as Record<string, unknown>;
		const filePath = (args.filePath ?? args.path) as string | undefined;
		if (!filePath) return;

		const worktree = process.cwd();
		const tag = await recordFileSnapshot(store, filePath, worktree);
		if (!tag) return;

		const header = formatHashlineHeader(filePath, tag);
		output.output = `${header}\n${output.output}`;
	};
}
