# AIC Lens

AIC Lens is a companion VS Code extension that estimates approximate GitHub Copilot Chat usage for the current prompt and context files.

## What it does

- Tracks the active editor selection and prompt text from the AIC Lens panel.
- Auto-includes likely context files (active file and visible editors) so file context is counted by default.
- Adds files through a picker and estimates how much context they contribute.
- Shows a per-model estimate in the sidebar and status bar.
- Makes the approximation explicit. GitHub Copilot does not expose exact per-prompt credit telemetry through the VS Code API.

## Model estimates

The built-in model profiles are configurable from VS Code settings:

- `AIC Lens: Default Model Id`
- `AIC Lens: Model Profiles`
- `AIC Lens: Include Active File Context`
- `AIC Lens: Include Visible Editors Context`
- `AIC Lens: Max Auto Context Files`
- `AIC Lens: Max File Bytes`

## Run locally

1. Install dependencies with `npm install`.
2. Compile with `npm run compile`.
3. Press `F5` in VS Code to launch the extension host.

## Commands

- `AIC Lens: Open Estimator`
- `AIC Lens: Add Files`
- `AIC Lens: Clear Files`
- `AIC Lens: Use Active Selection`

## Notes

This extension estimates token and credit usage from prompt text, selected text, and context files. It visualizes estimated input tokens and cache-eligible tokens. Output token usage is shown as unknown because response size is not predictable. It cannot read actual GitHub Copilot billing data and should be treated as a planning aid rather than a source of record.