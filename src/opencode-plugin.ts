export type Plugin = (input: PluginInput, options?: PluginOptions) => Promise<Hooks>;

export type PluginInput = {
	client: unknown;
	project: unknown;
	directory: string;
	worktree: string;
	serverUrl: unknown;
	$: unknown;
	experimental_workspace: unknown;
};

export type PluginOptions = Record<string, unknown>;

export type ToolContext = {
	sessionID: string;
	messageID: string;
	agent: string;
	directory: string;
	worktree: string;
	abort: AbortSignal;
	metadata(input: { title?: string; metadata?: Record<string, unknown> }): void;
};

export type ToolResult = string | {
	title?: string;
	output: string;
	metadata?: Record<string, unknown>;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type ToolArgsShape = Record<string, any>;

export type ToolDefinition = {
	description: string;
	args: ToolArgsShape;
	execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
};

export function tool<Args extends ToolArgsShape>(input: {
	description: string;
	args: Args;
	execute(args: Record<string, unknown>, context: ToolContext): Promise<ToolResult>;
}): ToolDefinition {
	return input as unknown as ToolDefinition;
}

export namespace tool {
	export const schema = {
		string: () => ({ type: "string" as const }),
		number: () => ({ type: "number" as const }),
		boolean: () => ({ type: "boolean" as const }),
		enum: <T extends readonly [string, ...string[]]>(values: T) => ({ type: "string" as const, enum: values }),
	} as const;
}

export interface Hooks {
	tool?: { [key: string]: ToolDefinition };
	"tool.execute.after"?: (input: {
		tool: string;
		sessionID: string;
		callID: string;
		args: unknown;
	}, output: { title: string; output: string; metadata: unknown }) => Promise<void>;
	"tool.execute.before"?: (input: {
		tool: string;
		sessionID: string;
		callID: string;
	}, output: { args: unknown }) => Promise<void>;
	event?: (input: { event: { type: string } }) => Promise<void>;
}
