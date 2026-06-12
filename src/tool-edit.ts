import { tool, type ToolContext, type ToolDefinition } from "./opencode-plugin";
import promptText from "./prompt.md" with { type: "text" };
import { Patch } from "./core/input";
import { Patcher } from "./core/patcher";
import { NodeFilesystem } from "./core/fs";
import { MismatchError } from "./core/mismatch";
import type { InMemorySnapshotStore } from "./core/snapshots";
import { recordFileSnapshot } from "./read-snapshot";

export function createHashlineEditTool(getStore: () => InMemorySnapshotStore): ToolDefinition {
	return tool({
		description: promptText,
		args: {
			input: tool.schema.string(),
		},
		async execute(args: { input: string }, context: ToolContext) {
			const store = getStore();
			const fs = new NodeFilesystem();
			const worktree = context.worktree;

			let patch: Patch;
			try {
				patch = Patch.parse(args.input, { cwd: worktree });
			} catch (err) {
				return `Error parsing hashline input: ${err instanceof Error ? err.message : String(err)}`;
			}

			const patcher = new Patcher({ fs, snapshots: store });

			try {
				const result = await patcher.apply(patch);
				const parts: string[] = [];

				for (const section of result.sections) {
					if (section.op === "noop") {
						parts.push(`No changes to ${section.path}. Re-read the file and try again.`);
						continue;
					}

					parts.push(section.header);
					parts.push(`${section.op === "create" ? "created" : "updated"}: ${section.path}`);
					recordFileSnapshot(store, section.path, worktree);
				}

				return parts.join("\n");
			} catch (err) {
				if (err instanceof MismatchError) {
					return `Tag mismatch on ${err.path}: the file has changed since you last read it (expected #${err.expectedFileHash}, got #${err.actualFileHash}). Re-read the file and try again.`;
				}
				return `Error applying edit: ${err instanceof Error ? err.message : String(err)}`;
			}
		},
	});
}
