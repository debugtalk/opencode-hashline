import { defineConfig } from "vitest/config";
import { readFileSync } from "node:fs";

const rawMd = () => ({
	name: "raw-md",
	transform(_code: string, id: string) {
		if (id.endsWith(".md")) {
			return {
				code: `export default ${JSON.stringify(readFileSync(id, "utf-8"))}`,
				map: null,
			};
		}
	},
});

export default defineConfig({
	plugins: [rawMd()],
	test: {
		globals: true,
	},
});
