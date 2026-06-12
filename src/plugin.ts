import type { Plugin, PluginInput } from "./opencode-plugin";
import { tool } from "./opencode-plugin";
import { createHashlineEditTool } from "./tool-edit";
import { createReadHook } from "./hook-read";
import { createSnapshotStore } from "./store";

const store = createSnapshotStore();

function getStore() {
	return store;
}

export const hashlineEditTool = createHashlineEditTool(getStore);

export const opencodeHashlinePlugin: Plugin = async (input: PluginInput) => {
	return {
		tool: {
			edit: hashlineEditTool,
		},
		"tool.execute.after": createReadHook({
			getStore,
		}),
	};
};
