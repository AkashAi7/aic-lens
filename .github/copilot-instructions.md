## AIC Lens Notes

- This workspace builds the AIC Lens VS Code extension.
- The extension estimates prompt, selection, and file context cost for Copilot-style chat flows.
- Treat all numbers as estimates only. GitHub Copilot does not expose exact per-prompt billing telemetry through the VS Code API.
- Keep the status bar and webview in sync when prompt text, selection text, files, or model profile changes.
- Model profiles come from the `aicLens` configuration namespace in `package.json`.
- Prefer small, testable changes and preserve the existing TypeScript extension structure.