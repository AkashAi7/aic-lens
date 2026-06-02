import * as vscode from 'vscode';

export interface ModelProfile {
	id: string;
	label: string;
	creditsPer1kTokens: number;
	tokenMultiplier: number;
}

export interface EstimateInput {
	prompt: string;
	selectionText: string;
	fileSummaries: FileEstimate[];
}

export interface FileEstimate {
	uri: vscode.Uri;
	name: string;
	tokens: number;
	characters: number;
	truncated: boolean;
}

export interface EstimateResult {
	model: ModelProfile;
	promptTokens: number;
	selectionTokens: number;
	fileTokens: number;
	totalTokens: number;
	estimatedCredits: number;
}
