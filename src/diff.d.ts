declare module "diff" {
	export interface Change {
		count?: number;
		value: string;
		added?: boolean;
		removed?: boolean;
	}

	export interface Hunk {
		oldStart: number;
		oldLines: number;
		newStart: number;
		newLines: number;
		lines: string[];
		linedelimiters: string[];
	}

	export interface ParsedDiff {
		oldFileName?: string;
		newFileName?: string;
		oldHeader?: string;
		newHeader?: string;
		hunks: Hunk[];
	}

	export interface PatchOptions {
		context?: number;
	}

	export function structuredPatch(
		oldFileName: string,
		newFileName: string,
		oldStr: string,
		newStr: string,
		oldHeader?: string,
		newHeader?: string,
		options?: PatchOptions,
	): ParsedDiff;

	export interface ApplyPatchOptions {
		fuzzFactor?: number;
		compareLine?: (lineNumber: number, line: string, operation: string, patchContent: string) => boolean;
	}

	export function applyPatch(source: string, patch: string | ParsedDiff | Hunk[], options?: ApplyPatchOptions): string | false;
}
