// Spec 041: one place for timeouts, versions and the test profile (research R2, R3, R4).
import * as path from 'node:path';

export const repo = path.resolve(import.meta.dirname, '..', '..');

export const timeouts = {
  ready: 120_000, // launch until server ready; cold Python extension activation on CI
  target: 5_000, // an action waits this long for its target
  settlePoll: 200,
  settle: 10_000,
  cleanup: 30_000, // a Python process holds the run folder ~3 s after close on Windows
};

export const vscodeVersion = process.env.E2E_VSCODE_VERSION ?? 'stable';

// Installs on 1.97.0 and stable (research R2). Its pack members (pylance, debugpy) are removed again;
// shortcut: python-envs comes in unpinned as a pack member on newer VS Code; pin it if its updates break runs.
export const pythonExtension = 'ms-python.python@2026.10.0';
export const unwantedPackMembers = ['ms-python.vscode-pylance', 'ms-python.debugpy'];

export function pythonPath(): string {
  const python = process.env.E2E_PYTHON;
  if (!python) {
    throw new Error('E2E_PYTHON is not set: point it to a Python interpreter with doorstop-vscode-server installed (pip install -e ./server).');
  }
  return python;
}

export function userSettings(python: string): Record<string, unknown> {
  return {
    'python.defaultInterpreterPath': python,
    'workbench.startupEditor': 'none',
    'workbench.tips.enabled': false,
    'workbench.reduceMotion': 'on',
    'update.mode': 'none',
    'extensions.autoUpdate': false,
    'extensions.autoCheckUpdates': false,
    'telemetry.telemetryLevel': 'off',
    'window.menuStyle': 'custom', // context menus in the DOM
    // 1.97 has no window.menuStyle; on Linux its default native title bar also makes context menus
    // native (not in the DOM). A custom title bar brings them back.
    'window.titleBarStyle': 'custom',
    'window.dialogStyle': 'custom', // modal confirmations in the DOM
    'files.simpleDialog.enable': true, // open/save dialogs as quick input, not native OS dialogs
    // Background problem checks (spec 032) add tree badges seconds after an area looks settled; a
    // test about problems turns them on with test.use({ settings }).
    'doorstop.problemReporting': 'off',
    // Spec 040 shows a "no GitHub or GitLab remote" toast seconds after start-up; the fixture copy has
    // no git remote. Copilot chat opens a side panel in stable.
    'doorstop.issueComments.enabled': false,
    'chat.disableAIFeatures': true,
    'workbench.secondarySideBar.defaultVisibility': 'hidden',
    // One logical line per observed editor line: wrapping depends on the OS font (also Markdown,
    // which wraps by default and is the Document View's language).
    'editor.wordWrap': 'off',
    '[markdown]': { 'editor.wordWrap': 'off' },
    // editor.type must type exactly what a step says: no auto-closing, auto-indent or suggestions.
    'editor.autoClosingBrackets': 'never',
    'editor.autoClosingQuotes': 'never',
    'editor.autoIndent': 'none',
    'editor.quickSuggestions': { other: false, comments: false, strings: false },
    'editor.suggestOnTriggerCharacters': false,
    'editor.acceptSuggestionOnEnter': 'off',
    // FR-017: outbound HTTP goes to a dead port; the extension's local server stays reachable.
    'http.proxy': 'http://127.0.0.1:9',
    'http.noProxy': ['127.0.0.1', 'localhost'],
  };
}
