import * as vscode from 'vscode';
import { estimateFile, estimateUsage } from './estimator';
import { AicLensViewProvider } from './webviewViewProvider';
import { FileEstimate } from './types';

export function activate(context: vscode.ExtensionContext): void {
	const output = vscode.window.createOutputChannel('AIC Lens');
	const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 200);
	statusBar.name = 'AIC Lens Token Count';
	statusBar.command = 'aicLens.openPanel';
	statusBar.show();
	let autoRefreshTimer: NodeJS.Timeout | undefined;

	const viewProvider = new AicLensViewProvider(context.extensionUri, () => updateStatusBar());
	context.subscriptions.push(
		output,
		statusBar,
		vscode.window.registerWebviewViewProvider(AicLensViewProvider.viewType, viewProvider),
		vscode.commands.registerCommand('aicLens.openPanel', () => {
			void vscode.commands.executeCommand('workbench.view.extension.aicLens.container');
		}),
		vscode.commands.registerCommand('aicLens.addFiles', async () => {
			const picked = await vscode.window.showOpenDialog({
				canSelectFiles: true,
				canSelectFolders: false,
				canSelectMany: true,
				openLabel: 'Add files to AIC Lens',
			});

			if (!picked?.length) {
				return;
			}

			const files = await loadFileEstimates(picked);
			viewProvider.addFiles(files);
		}),
		vscode.commands.registerCommand('aicLens.removeAllFiles', () => {
			viewProvider.clearFiles();
			void updateStatusBar();
		}),
		vscode.commands.registerCommand('aicLens.useActiveSelection', () => {
			const editor = vscode.window.activeTextEditor;
			if (!editor) {
				return;
			}
			const selection = editor.document.getText(editor.selection);
			viewProvider.setSelectionText(selection);
		}),
		vscode.window.onDidChangeActiveTextEditor((editor) => {
			if (editor) {
				viewProvider.setSelectionText(editor.document.getText(editor.selection));
			}
			scheduleAutoContextRefresh();
		}),
		vscode.window.onDidChangeTextEditorSelection((event) => {
			if (event.textEditor === vscode.window.activeTextEditor) {
				viewProvider.setSelectionText(event.textEditor.document.getText(event.selections[0]));
			}
			scheduleAutoContextRefresh();
		}),
		vscode.workspace.onDidChangeTextDocument((event) => {
			if (vscode.window.activeTextEditor?.document.uri.toString() === event.document.uri.toString()) {
				scheduleAutoContextRefresh();
			}
		}),
		vscode.window.onDidChangeVisibleTextEditors(() => {
			scheduleAutoContextRefresh();
		}),
		vscode.workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration('aicLens')) {
				scheduleAutoContextRefresh();
			}
		})
	);

	void refreshAutoContextFiles();

	function scheduleAutoContextRefresh(): void {
		if (autoRefreshTimer) {
			clearTimeout(autoRefreshTimer);
		}
		autoRefreshTimer = setTimeout(() => {
			void refreshAutoContextFiles();
		}, 200);
	}

	async function refreshAutoContextFiles(): Promise<void> {
		const contextUris = collectAutoContextUris();
		const files = await loadFileEstimates(contextUris, detectSourceForUri);
		viewProvider.setAutoFiles(files);
		await updateStatusBar();
	}

	function detectSourceForUri(uri: vscode.Uri): 'active' | 'visible' {
		if (vscode.window.activeTextEditor?.document.uri.toString() === uri.toString()) {
			return 'active';
		}
		return 'visible';
	}

	function collectAutoContextUris(): vscode.Uri[] {
		const config = vscode.workspace.getConfiguration('aicLens');
		const includeActiveFile = config.get<boolean>('includeActiveFileContext', true);
		const includeVisibleEditors = config.get<boolean>('includeVisibleEditorsContext', true);
		const maxAutoContextFiles = config.get<number>('maxAutoContextFiles', 8);
		const uriMap = new Map<string, vscode.Uri>();

		const addUri = (uri: vscode.Uri | undefined): void => {
			if (!uri || uri.scheme !== 'file') {
				return;
			}
			if (!uriMap.has(uri.toString())) {
				uriMap.set(uri.toString(), uri);
			}
		};

		if (includeActiveFile) {
			addUri(vscode.window.activeTextEditor?.document.uri);
		}

		if (includeVisibleEditors) {
			for (const editor of vscode.window.visibleTextEditors) {
				addUri(editor.document.uri);
			}
		}

		return Array.from(uriMap.values()).slice(0, Math.max(1, maxAutoContextFiles));
	}

	async function updateStatusBar(): Promise<void> {
		const model = viewProvider.getSelectedModel();
		const estimate = estimateUsage(viewProvider.getInput(), model);
		statusBar.text = `$(symbol-key) AIC ${model.label}: ${estimate.totalTokens} tok`;
		statusBar.tooltip = new vscode.MarkdownString(
			`**AIC Lens**\n\nApproximate estimate for ${model.label}.\n\n- Estimated billed tokens: ${estimate.totalTokens}\n- Input tokens: ${estimate.inputTokens}\n- Cache-eligible tokens: ${estimate.cacheEligibleTokens}\n- Estimated credits: ${estimate.estimatedCredits.toFixed(3)}\n- Output tokens: unknown (response not predictable)`
		);
		statusBar.backgroundColor = undefined;
	}
}

async function loadFileEstimates(
	uris: vscode.Uri[],
	resolveSource?: (uri: vscode.Uri) => 'manual' | 'active' | 'visible'
): Promise<FileEstimate[]> {
	const estimates = await Promise.all(
		uris.map(async (uri) => {
			const estimate = await estimateFile(uri);
			if (resolveSource) {
				estimate.source = resolveSource(uri);
			}
			return estimate;
		})
	);
	return estimates;
}

export function deactivate(): void {}
