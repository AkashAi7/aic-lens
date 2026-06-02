import * as vscode from 'vscode';
import { EstimateInput, EstimateResult, FileEstimate, ModelProfile } from './types';

const CHARS_PER_TOKEN = 4;
const PROMPT_OVERHEAD_TOKENS = 12;
const FILE_OVERHEAD_TOKENS = 24;
const SELECTION_OVERHEAD_TOKENS = 16;

export function loadModelProfiles(): ModelProfile[] {
	const config = vscode.workspace.getConfiguration('aicLens');
	const profiles = config.get<Array<Partial<ModelProfile>>>('modelProfiles', []);
	return profiles
		.map((profile) => ({
			id: profile.id ?? 'unknown',
			label: profile.label ?? profile.id ?? 'Unknown model',
			creditsPer1kTokens: Number(profile.creditsPer1kTokens ?? 1),
			tokenMultiplier: Number(profile.tokenMultiplier ?? 1),
		}))
		.filter((profile) => profile.id.trim().length > 0);
}

export function getDefaultModel(profiles: ModelProfile[]): ModelProfile {
	const config = vscode.workspace.getConfiguration('aicLens');
	const defaultModelId = config.get<string>('defaultModelId', profiles[0]?.id ?? 'gpt-5.4-mini');
	return profiles.find((profile) => profile.id === defaultModelId) ?? profiles[0] ?? {
		id: defaultModelId,
		label: defaultModelId,
		creditsPer1kTokens: 1,
		tokenMultiplier: 1,
	};
}

export function estimateTokens(text: string): number {
	if (!text.trim()) {
		return 0;
	}

	const cleaned = text.replace(/\s+/g, ' ').trim();
	return Math.max(1, Math.ceil(cleaned.length / CHARS_PER_TOKEN));
}

export async function estimateFile(uri: vscode.Uri): Promise<FileEstimate> {
	const stats = await vscode.workspace.fs.stat(uri);
	const maxBytes = vscode.workspace.getConfiguration('aicLens').get<number>('maxFileBytes', 500000);
	const limited = stats.size > maxBytes;
	const bytes = limited ? maxBytes : stats.size;
	const buffer = await vscode.workspace.fs.readFile(uri);
	const slice = limited ? buffer.slice(0, bytes) : buffer;
	const text = new TextDecoder('utf-8').decode(slice);
	const characters = text.length;
	const tokens = estimateTokens(text) + FILE_OVERHEAD_TOKENS;
	return {
		uri,
		name: vscode.workspace.asRelativePath(uri, false),
		tokens,
		characters,
		truncated: limited,
	};
}

export function estimateUsage(input: EstimateInput, model: ModelProfile): EstimateResult {
	const promptTokens = estimateTokens(input.prompt) + PROMPT_OVERHEAD_TOKENS;
	const selectionTokens = estimateTokens(input.selectionText) + SELECTION_OVERHEAD_TOKENS;
	const fileTokens = input.fileSummaries.reduce((sum, file) => sum + file.tokens, 0);
	const inputTokens = promptTokens + selectionTokens + fileTokens;
	const cacheEligibleTokens = selectionTokens + fileTokens;
	const totalTokens = Math.max(1, Math.ceil(inputTokens * model.tokenMultiplier));
	const estimatedCredits = Number(((totalTokens / 1000) * model.creditsPer1kTokens).toFixed(3));

	return {
		model,
		promptTokens,
		selectionTokens,
		fileTokens,
		inputTokens,
		cacheEligibleTokens,
		totalTokens,
		estimatedCredits,
	};
}
