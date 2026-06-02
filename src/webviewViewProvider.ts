import * as vscode from 'vscode';
import { estimateUsage, getDefaultModel, loadModelProfiles } from './estimator';
import { EstimateInput, FileEstimate, ModelProfile } from './types';

interface ViewState {
	prompt: string;
	selectionText: string;
	manualFiles: FileEstimate[];
	autoFiles: FileEstimate[];
	modelId: string;
}

export class AicLensViewProvider implements vscode.WebviewViewProvider {
	public static readonly viewType = 'aicLens.view';

	private view?: vscode.WebviewView;
	private readonly state: ViewState = {
		prompt: '',
		selectionText: '',
		manualFiles: [],
		autoFiles: [],
		modelId: getDefaultModel(loadModelProfiles()).id,
	};

	constructor(private readonly extensionUri: vscode.Uri, private readonly onStateChanged: () => void) {}

	resolveWebviewView(view: vscode.WebviewView): void | Thenable<void> {
		this.view = view;
		view.webview.options = {
			enableScripts: true,
			localResourceRoots: [this.extensionUri],
		};
		view.webview.html = this.getHtml(view.webview);
		view.webview.onDidReceiveMessage((message) => this.handleMessage(message));
		this.pushState();
	}

	public setPrompt(prompt: string): void {
		this.state.prompt = prompt;
		this.pushState();
	}

	public setSelectionText(selectionText: string): void {
		this.state.selectionText = selectionText;
		this.pushState();
	}

	public setModel(modelId: string): void {
		this.state.modelId = modelId;
		this.pushState();
	}

	public replaceFiles(files: FileEstimate[]): void {
		this.state.manualFiles = files.map((file) => ({ ...file, source: 'manual' }));
		this.pushState();
	}

	public addFiles(files: FileEstimate[]): void {
		const manualFiles = files.map((file) => ({ ...file, source: 'manual' as const }));
		this.state.manualFiles = [
			...this.state.manualFiles,
			...manualFiles.filter((file) => !this.state.manualFiles.some((existing) => existing.uri.toString() === file.uri.toString())),
		];
		this.pushState();
	}

	public setAutoFiles(files: FileEstimate[]): void {
		this.state.autoFiles = files;
		this.pushState();
	}

	public clearFiles(): void {
		this.state.manualFiles = [];
		this.pushState();
	}

	public getInput(): EstimateInput {
		return {
			prompt: this.state.prompt,
			selectionText: this.state.selectionText,
			fileSummaries: this.getCombinedFiles(),
		};
	}

	public getCombinedFiles(): FileEstimate[] {
		const deduped = new Map<string, FileEstimate>();
		for (const file of this.state.autoFiles) {
			deduped.set(file.uri.toString(), file);
		}
		for (const file of this.state.manualFiles) {
			deduped.set(file.uri.toString(), file);
		}
		return Array.from(deduped.values());
	}

	public getSelectedModel(): ModelProfile {
		const profiles = loadModelProfiles();
		return profiles.find((profile) => profile.id === this.state.modelId) ?? getDefaultModel(profiles);
	}

	private handleMessage(message: { type: string; value?: string }): void {
		switch (message.type) {
			case 'setPrompt':
				this.state.prompt = message.value ?? '';
				this.pushState();
				break;
			case 'setSelectionText':
				this.state.selectionText = message.value ?? '';
				this.pushState();
				break;
			case 'setModel':
				this.state.modelId = message.value ?? this.state.modelId;
				this.pushState();
				break;
			case 'requestRefresh':
				this.pushState();
				break;
			case 'clearFiles':
				this.clearFiles();
				break;
		}
	}

	private pushState(): void {
		if (!this.view) {
			return;
		}

		const profiles = loadModelProfiles();
		const model = profiles.find((profile) => profile.id === this.state.modelId) ?? getDefaultModel(profiles);
		const combinedFiles = this.getCombinedFiles();
		const estimate = estimateUsage({
			prompt: this.state.prompt,
			selectionText: this.state.selectionText,
			fileSummaries: combinedFiles,
		}, model);
		this.view.webview.postMessage({
			type: 'state',
			state: {
				prompt: this.state.prompt,
				selectionText: this.state.selectionText,
				modelId: this.state.modelId,
				files: combinedFiles,
				manualFileCount: this.state.manualFiles.length,
				autoFileCount: this.state.autoFiles.length,
			},
			estimate,
			profiles,
		});
		this.onStateChanged();
	}

	private getHtml(webview: vscode.Webview): string {
		const nonce = getNonce();
		return /* html */ `<!DOCTYPE html>
		<html lang="en">
		<head>
			<meta charset="UTF-8">
			<meta name="viewport" content="width=device-width, initial-scale=1.0">
			<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
			<title>AIC Lens</title>
			<style>
				:root {
					color-scheme: dark;
					font-family: var(--vscode-font-family);
					--bg: color-mix(in srgb, var(--vscode-editor-background) 88%, #08111f);
					--card: color-mix(in srgb, var(--vscode-editor-background) 86%, #12213b);
					--accent: var(--vscode-button-background);
					--accentText: var(--vscode-button-foreground);
				}
				body {
					margin: 0;
					padding: 16px;
					background: radial-gradient(circle at top, rgba(0, 180, 255, 0.16), transparent 34%), var(--bg);
					color: var(--vscode-foreground);
				}
				.card {
					background: var(--card);
					border: 1px solid color-mix(in srgb, var(--vscode-foreground) 12%, transparent);
					border-radius: 14px;
					padding: 14px;
					margin-bottom: 12px;
				}
				h1 {
					font-size: 18px;
					margin: 0 0 8px;
				}
				label {
					display: block;
					font-size: 12px;
					margin: 10px 0 6px;
					opacity: 0.8;
				}
				textarea, select {
					width: 100%;
					box-sizing: border-box;
					border-radius: 10px;
					border: 1px solid color-mix(in srgb, var(--vscode-foreground) 10%, transparent);
					background: var(--vscode-input-background);
					color: var(--vscode-input-foreground);
					padding: 10px;
				}
				textarea {
					min-height: 96px;
					resize: vertical;
				}
				.row {
					display: flex;
					gap: 8px;
				}
				button {
					border: 0;
					border-radius: 10px;
					padding: 10px 12px;
					background: var(--accent);
					color: var(--accentText);
					cursor: pointer;
				}
				button.secondary {
					background: transparent;
					color: var(--vscode-foreground);
					border: 1px solid color-mix(in srgb, var(--vscode-foreground) 14%, transparent);
				}
				.metric {
					display: grid;
					grid-template-columns: 1fr auto;
					gap: 8px;
					padding: 8px 0;
					border-bottom: 1px solid color-mix(in srgb, var(--vscode-foreground) 8%, transparent);
				}
				.metric:last-child { border-bottom: 0; }
				.badge {
					display: inline-block;
					padding: 4px 8px;
					border-radius: 999px;
					background: color-mix(in srgb, var(--accent) 20%, transparent);
					font-size: 12px;
				}
				.small { font-size: 12px; opacity: 0.8; }
				.files { margin: 0; padding-left: 18px; }
			</style>
		</head>
		<body>
			<div class="card">
				<h1>AIC Lens</h1>
				<div class="small">Approximate Copilot Chat credit visibility. Not actual billing telemetry.</div>
				<label for="model">Model</label>
				<select id="model"></select>
				<label for="prompt">Prompt</label>
				<textarea id="prompt" placeholder="Type the prompt you plan to send to Copilot Chat..."></textarea>
				<label for="selection">Active selection</label>
				<textarea id="selection" placeholder="Selected editor text appears here."></textarea>
				<div class="row" style="margin-top: 10px;">
					<button id="refresh">Refresh</button>
					<button class="secondary" id="clearFiles">Clear files</button>
				</div>
			</div>
			<div class="card">
				<div class="metric"><span>Estimated tokens</span><strong id="tokens">0</strong></div>
				<div class="metric"><span>Input tokens</span><strong id="inputTokens">0</strong></div>
				<div class="metric"><span>Cache-eligible tokens</span><strong id="cacheTokens">0</strong></div>
				<div class="metric"><span>Output tokens</span><strong>unknown</strong></div>
				<div class="metric"><span>Estimated credits</span><strong id="credits">0.000</strong></div>
				<div class="metric"><span>Files included</span><strong id="fileCount">0</strong></div>
				<div class="metric"><span>Auto / manual files</span><strong id="fileSplit">0 / 0</strong></div>
				<div class="metric"><span>Model</span><strong id="modelLabel">-</strong></div>
			</div>
			<div class="card">
				<div class="small">Files</div>
				<ul id="files" class="files"></ul>
			</div>
			<script nonce="${nonce}">
				const vscode = acquireVsCodeApi();
				const modelSelect = document.getElementById('model');
				const prompt = document.getElementById('prompt');
				const selection = document.getElementById('selection');
				const tokens = document.getElementById('tokens');
				const inputTokens = document.getElementById('inputTokens');
				const cacheTokens = document.getElementById('cacheTokens');
				const credits = document.getElementById('credits');
				const fileCount = document.getElementById('fileCount');
				const fileSplit = document.getElementById('fileSplit');
				const modelLabel = document.getElementById('modelLabel');
				const files = document.getElementById('files');
				const refresh = document.getElementById('refresh');
				const clearFiles = document.getElementById('clearFiles');

				function send(type, value) {
					vscode.postMessage({ type, value });
				}

				prompt.addEventListener('input', () => send('setPrompt', prompt.value));
				selection.addEventListener('input', () => send('setSelectionText', selection.value));
				modelSelect.addEventListener('change', () => send('setModel', modelSelect.value));
				refresh.addEventListener('click', () => send('requestRefresh'));
				clearFiles.addEventListener('click', () => send('clearFiles'));

				window.addEventListener('message', (event) => {
					const message = event.data;
					if (message.type !== 'state') {
						return;
					}
					const state = message.state;
					const estimate = message.estimate;
					const profiles = message.profiles;
					modelSelect.innerHTML = '';
					for (const profile of profiles) {
						const option = document.createElement('option');
						option.value = profile.id;
						option.textContent = profile.label;
						if (profile.id === state.modelId) {
							option.selected = true;
						}
						modelSelect.appendChild(option);
					}
					prompt.value = state.prompt;
					selection.value = state.selectionText;
					tokens.textContent = String(estimate.totalTokens);
					inputTokens.textContent = String(estimate.inputTokens);
					cacheTokens.textContent = String(estimate.cacheEligibleTokens);
					credits.textContent = estimate.estimatedCredits.toFixed(3);
					fileCount.textContent = String(state.files.length);
					fileSplit.textContent = String(state.autoFileCount) + ' / ' + String(state.manualFileCount);
					modelLabel.textContent = estimate.model.label;
					files.innerHTML = '';
					for (const file of state.files) {
						const item = document.createElement('li');
						const sourceTag = file.source ? ' [' + file.source + ']' : '';
						item.textContent = file.name + sourceTag + ' • ' + file.tokens + ' tokens' + (file.truncated ? ' • truncated' : '');
						files.appendChild(item);
					}
				});
			</script>
		</body>
		</html>`;
	}
}

function getNonce(): string {
	const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
	let nonce = '';
	for (let index = 0; index < 32; index += 1) {
		nonce += possible.charAt(Math.floor(Math.random() * possible.length));
	}
	return nonce;
}
