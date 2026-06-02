import * as vscode from 'vscode';
import { estimateFile, estimateUsage, getDefaultModel, loadModelProfiles } from './estimator';
import { AicLensViewProvider } from './webviewViewProvider';
import { FileEstimate } from './types';

export function activate(context: vscode.ExtensionContext): void {
	const output = vscode.window.createOutputChannel('AIC Lens');
	const statusBar = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 200);
	statusBar.name = 'AIC Lens Token Count';
	statusBar.command = 'aicLens.openPanel';
	statusBar.show();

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
			updateStatusBar();
		}),
		vscode.window.onDidChangeTextEditorSelection((event) => {
			if (event.textEditor === vscode.window.activeTextEditor) {
				viewProvider.setSelectionText(event.textEditor.document.getText(event.selections[0]));
			}
			updateStatusBar();
		}),
		vscode.workspace.onDidChangeTextDocument((event) => {
			if (vscode.window.activeTextEditor?.document.uri.toString() === event.document.uri.toString()) {
				updateStatusBar();
			}
		}),
		vscode.workspace.onDidChangeConfiguration((event) => {
			if (event.affectsConfiguration('aicLens')) {
				updateStatusBar();
			}
		})
	);

	void updateStatusBar();

	async function updateStatusBar(): Promise<void> {
		const profiles = loadModelProfiles();
		const model = getDefaultModel(profiles);
		const estimate = estimateUsage(viewProvider.getInput(), model);
		statusBar.text = `$(symbol-key) ${estimate.totalTokens} tok`;
		statusBar.tooltip = new vscode.MarkdownString(
			`**AIC Lens**\n\nApproximate estimate for ${model.label}.\n\n- Tokens: ${estimate.totalTokens}\n- Credits: ${estimate.estimatedCredits.toFixed(3)}\n- Prompt tokens: ${estimate.promptTokens}\n- Selection tokens: ${estimate.selectionTokens}\n- File tokens: ${estimate.fileTokens}`
		);
		statusBar.backgroundColor = undefined;
	}
}

async function loadFileEstimates(uris: vscode.Uri[]): Promise<FileEstimate[]> {
	const estimates = await Promise.all(uris.map(async (uri) => estimateFile(uri)));
	return estimates;
}

export function deactivate(): void {}
