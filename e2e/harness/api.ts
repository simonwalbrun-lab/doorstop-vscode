// Spec 041: the one set of actions and observations used by scripted tests, replay and the MCP
// server (FR-004 to FR-006, FR-009). contracts/actions.md.
import type { FrameLocator, Locator, Page } from '@playwright/test';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { timeouts } from './config.ts';
import { fillQuickInput, normalize, type Run } from './launch.ts';

export type Key = 'Enter' | 'Escape' | 'Tab' | 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight';

export type Action =
  | { kind: 'tree.expand'; path: string[] }
  | { kind: 'tree.select'; path: string[] }
  | { kind: 'tree.contextMenu'; path: string[]; entry?: string }
  | { kind: 'menu.pick'; entry: string }
  | { kind: 'command.run'; id: string }
  | { kind: 'quickpick.pick'; label: string }
  | { kind: 'input.type'; text: string }
  | { kind: 'dialog.pick'; button: string }
  | { kind: 'key.press'; key: Key }
  | { kind: 'editor.open'; path: string }
  | { kind: 'editor.type'; text: string; line?: number; column?: number }
  | { kind: 'editor.save' }
  | { kind: 'codelens.click'; title: string; line?: number }
  | { kind: 'hover.open'; line: number; column: number }
  | { kind: 'webview.click'; title: string; role: string; name: string }
  | { kind: 'webview.type'; title: string; role: string; name: string; text: string }
  | { kind: 'notebook.editCell'; cell: number; text: string }
  | { kind: 'notebook.runCell'; cell: number };

export type Observation =
  | { area: 'tree' | 'editor' | 'codelens' | 'hover' | 'notifications' | 'quickInput' | 'menu' | 'notebookOutput' }
  | { area: 'webview'; title: string }
  | { area: 'file'; path: string };

/** An action or observation that failed; `message` is what a step script records as `error`. */
export class StepError extends Error {}
export const notAllowed = (reason: string) => new StepError(`not allowed: ${reason}`);
export const targetNotFound = (what: string) => new StepError(`target not found: ${what}`);
export const crashed = (message: string) => new StepError(`crashed: ${message}`);

// ---------------------------------------------------------------- actions

export async function perform(run: Run, action: Action): Promise<void> {
  await guard(run, async () => {
    const { window } = run;
    switch (action.kind) {
      case 'tree.expand':
        await expandPath(run, action.path);
        return;
      case 'tree.select':
        await (await treeRow(run, action.path)).click();
        return;
      case 'tree.contextMenu':
        await (await treeRow(run, action.path)).click({ button: 'right' });
        await visible(menuLocator(window), 'context menu');
        if (action.entry !== undefined) {
          await pickMenuEntry(window, action.entry);
        }
        return;
      case 'menu.pick':
        await pickMenuEntry(window, action.entry);
        return;
      case 'command.run': {
        const label = run.commands.get(action.id);
        if (label === undefined) {
          throw targetNotFound(`command ${action.id}`);
        }
        await runPaletteCommand(window, label);
        return;
      }
      case 'quickpick.pick':
        await (await visible(quickInputRow(window, action.label), `quick pick item "${action.label}"`)).click();
        return;
      case 'input.type':
        await fillQuickInput(window, action.text).catch(() => { throw targetNotFound('input box'); });
        await window.keyboard.press('Enter');
        return;
      case 'dialog.pick':
        await (await visible(window.locator('.monaco-dialog-box').getByRole('button', { name: action.button, exact: true }), `dialog button "${action.button}"`)).click();
        return;
      case 'key.press':
        await window.keyboard.press(action.key);
        return;
      case 'editor.open':
        await openFile(run, action.path);
        return;
      case 'editor.type':
        if (action.line !== undefined) {
          await goTo(window, action.line, action.column ?? 1);
        }
        await window.keyboard.type(action.text);
        return;
      case 'editor.save':
        await window.keyboard.press('ControlOrMeta+S');
        await window.locator('.part.editor .tab.active.dirty').waitFor({ state: 'detached', timeout: timeouts.target })
          .catch(() => { throw targetNotFound('saved editor (tab still dirty)'); });
        return;
      case 'codelens.click': {
        if (action.line !== undefined) {
          // VS Code lists the lenses of the cursor's line in a quick pick: no pixel geometry needed.
          await goTo(window, action.line, 1);
          await runPaletteCommand(window, 'Show CodeLens Commands for Current Line');
          await (await visible(quickInputRow(window, action.title), `CodeLens "${action.title}" on line ${action.line}`)).click();
          return;
        }
        const lens = window.locator(`${activeEditor} .codelens-decoration a`)
          .filter({ hasText: new RegExp(`^\\s*${escapeRegExp(action.title)}\\s*$`) });
        const count = await lens.count();
        if (count > 1) {
          throw targetNotFound(`a single CodeLens "${action.title}" (${count} found; give its line)`);
        }
        await (await visible(lens, `CodeLens "${action.title}"`)).click();
        return;
      }
      case 'hover.open':
        // Cursor + "Show Hover" instead of mouse coordinates: same result on every screen.
        await goTo(window, action.line, action.column);
        await window.keyboard.press('ControlOrMeta+K');
        await window.keyboard.press('ControlOrMeta+I'); // "Show Hover"; its palette title differs between versions
        await visible(hoverLocator(window), 'hover');
        return;
      case 'webview.click':
        await (await visible((await webviewFrame(window, action.title)).getByRole(action.role as never, { name: action.name }), `${action.role} "${action.name}" in ${action.title}`)).click();
        return;
      case 'webview.type':
        await (await visible((await webviewFrame(window, action.title)).getByRole(action.role as never, { name: action.name }), `${action.role} "${action.name}" in ${action.title}`)).fill(action.text);
        return;
      case 'notebook.editCell':
        await focusNotebookCell(window, action.cell);
        await window.keyboard.press('Enter'); // edit mode
        await window.keyboard.press('ControlOrMeta+A');
        await window.keyboard.type(action.text);
        await window.keyboard.press('Escape'); // back to command mode
        return;
      case 'notebook.runCell':
        await focusNotebookCell(window, action.cell);
        // Not Ctrl+Enter: in command mode it inserts a new cell instead of running this one.
        await runPaletteCommand(window, 'Notebook: Execute Cell');
        return;
    }
  });
}

// ---------------------------------------------------------------- observations

/** Reads an area once it has settled (FR-006): two equal reads 200 ms apart and no progress bar. */
export async function observe(run: Run, observation: Observation): Promise<string> {
  return guard(run, async () => {
    const deadline = Date.now() + timeouts.settle;
    let previous: string | undefined;
    for (;;) {
      const value = normalize(run, await read(run, observation));
      if (value === previous && !(await busy(run.window))) {
        return value;
      }
      if (Date.now() > deadline) {
        throw new StepError(`${observation.area} did not settle within ${timeouts.settle / 1000} s`);
      }
      previous = value;
      await run.window.waitForTimeout(timeouts.settlePoll);
    }
  });
}

async function read(run: Run, observation: Observation): Promise<string> {
  const { window } = run;
  switch (observation.area) {
    case 'tree':
      return treeLines(treeLocator(window));
    case 'editor':
      return linesByTop(window.locator(`${activeEditor} .view-lines .view-line`));
    case 'codelens':
      return lensLines(window.locator(`${activeEditor} .codelens-decoration`));
    case 'hover':
      return snapshotOrEmpty(hoverLocator(window));
    case 'notifications':
      return snapshotOrEmpty(window.locator('.notifications-toasts .notification-toast'));
    case 'quickInput':
      return snapshotOrEmpty(window.locator('.quick-input-widget'));
    case 'menu':
      return snapshotOrEmpty(menuLocator(window));
    case 'webview':
      return snapshotOrEmpty((await webviewFrame(window, observation.title)).locator('body'));
    case 'notebookOutput':
      return snapshotOrEmpty(notebookOutputs(window));
    case 'file':
      return readWorkspacePath(run, observation.path);
  }
}

function readWorkspacePath(run: Run, relative: string): string {
  const file = path.join(run.workspace, relative);
  if (!fs.existsSync(file)) {
    return '<missing>';
  }
  if (fs.statSync(file).isDirectory()) {
    return fs.readdirSync(file, { withFileTypes: true })
      .map(e => (e.isDirectory() ? `${e.name}/` : e.name))
      .sort()
      .join('\n');
  }
  return fs.readFileSync(file, 'utf-8');
}

// ---------------------------------------------------------------- locators and helpers

const activeEditor = '.part.editor .editor-group-container.active';

const treeLocator = (window: Page) => window.getByRole('tree', { name: 'Explorer' });
// VS Code keeps hidden menus (e.g. chat's) in the DOM too: only the visible one counts.
const menuLocator = (window: Page) => window.getByRole('menu').filter({ visible: true });
const hoverLocator = (window: Page) => window.locator('.monaco-hover:not(.hidden) .monaco-hover-content');
// The whole label, not a prefix ("Execute Cell" must not pick "Execute Cell and Below"): after it only
// the end, a ", description" or a keybinding may follow. Case-insensitive: command titles change case
// between VS Code versions ("for" / "For").
export const labelPattern = (label: string) => new RegExp(`^${escapeRegExp(label)}(?=$|,|Ctrl|Shift|Alt|Cmd|F\\d)`, 'i');
const quickInputRow = (window: Page, label: string) =>
  window.locator('.quick-input-widget').getByRole('option', { name: labelPattern(label) });
/**
 * The cell list is virtualized (off-screen cells are not in the DOM), so cells are reached by keyboard
 * in command mode: first cell, then ArrowDown `cell` times. Clicking into the list is avoided: its
 * margins hold the "insert cell" toolbars. The status bar ("Cell n of m") confirms the target.
 */
async function focusNotebookCell(window: Page, cell: number): Promise<void> {
  const cellStatus = (n: string) => window.locator('.statusbar').getByText(new RegExp(`^Cell ${n} of \\d+$`)).first();
  // The notebook shows before its cell list takes keys; its "Cell n of m" status item says it is ready.
  await cellStatus('\\d+').waitFor({ timeout: timeouts.target }).catch(() => { throw targetNotFound('notebook editor'); });
  await runPaletteCommand(window, 'View: Focus Active Editor Group'); // a tab click would focus the tab
  // Keys sent before the notebook has focus go nowhere (the palette hands focus back asynchronously).
  await window.locator('.notebookOverlay :focus').first().waitFor({ timeout: timeouts.target })
    .catch(() => { throw targetNotFound('focus in the notebook'); });
  await window.keyboard.press('Escape'); // command mode
  await window.keyboard.press('ControlOrMeta+Home');
  for (let i = 0; i < cell; i++) {
    await window.keyboard.press('ArrowDown');
  }
  await cellStatus(String(cell + 1)).waitFor({ timeout: timeouts.target }).catch(() => { throw targetNotFound(`notebook cell ${cell}`); });
}

/** The webview of the editor tab with this title: activate the tab, then enter its two iframes. */
async function webviewFrame(window: Page, title: string): Promise<FrameLocator> {
  // Webview iframes live outside the editor DOM and only the active one is visible, so an inactive tab
  // is activated first. An active one is not clicked: the click would move focus, and an observation
  // must not change what later keys reach. Notebook output webviews are excluded.
  const tab = await visible(window.locator('.part.editor .tabs-container').getByRole('tab', { name: new RegExp(`^${escapeRegExp(title)}`) }), `editor tab "${title}"`);
  if ((await tab.getAttribute('aria-selected')) !== 'true') {
    await tab.click();
  }
  return window
    .locator('xpath=//iframe[contains(@class,"webview") and contains(@class,"ready") and not(ancestor::*[contains(@class,"notebook-editor")])]')
    .filter({ visible: true })
    .first()
    .contentFrame()
    .locator('iframe#active-frame')
    .contentFrame();
}

/**
 * All outputs of the visible notebook. They live in one webview inside the cell list, keyed by cell
 * ids rather than indexes, so they are read together in screen order.
 */
function notebookOutputs(window: Page): Locator {
  return window
    .locator('.notebookOverlay .cell-list-container iframe.webview.ready')
    .filter({ visible: true })
    .first()
    .contentFrame()
    .locator('iframe#active-frame')
    .contentFrame()
    .locator('.output');
}

async function snapshotOrEmpty(locator: Locator): Promise<string> {
  const first = locator.first();
  if (!(await first.isVisible().catch(() => false))) {
    return '';
  }
  const all = await locator.all();
  const parts: string[] = [];
  for (const part of all) {
    if (await part.isVisible().catch(() => false)) {
      parts.push(await part.ariaSnapshot());
    }
  }
  return parts.join('\n');
}

/** Text of absolutely positioned rows (editor lines, CodeLenses) in screen order. */
async function linesByTop(locator: Locator): Promise<string> {
  const rows = await locator.evaluateAll(els => els
    .map(e => ({ top: e.getBoundingClientRect().top, text: (e as HTMLElement).innerText }))
    .sort((a, b) => a.top - b.top)
    .map(r => r.text.replace(/ /g, ' ')));
  return rows.join('\n');
}

/**
 * One line per tree row: two spaces per level, its name, then [expanded] / [selected]. Not the raw
 * ARIA snapshot: that holds the inline toolbar of whichever row the mouse is over, and VS Code
 * versions differ in toolbar names and the ", has actions" name suffix.
 */
async function treeLines(tree: Locator): Promise<string> {
  if (!(await tree.isVisible().catch(() => false))) {
    return '';
  }
  const rows = await tree.getByRole('treeitem').evaluateAll(els => els
    .map(e => ({
      top: e.getBoundingClientRect().top,
      level: Number(e.getAttribute('aria-level') ?? '1'),
      name: (e.getAttribute('aria-label') ?? '').replace(/, has actions$/, ''),
      state: [e.getAttribute('aria-expanded') === 'true' ? ' [expanded]' : '', e.getAttribute('aria-selected') === 'true' ? ' [selected]' : ''].join(''),
    }))
    .sort((a, b) => a.top - b.top)
    .map(r => `${'  '.repeat(r.level - 1)}${r.name}${r.state}`));
  return rows.join('\n');
}

/**
 * One line per visible CodeLens row, "A | B | C", top to bottom. innerText breaks between the links,
 * and rows scrolled out of view keep their element with an empty innerText, so it only says what is
 * visible; the text comes from textContent.
 */
async function lensLines(locator: Locator): Promise<string> {
  const rows = await locator.evaluateAll(els => els
    .filter(e => (e as HTMLElement).innerText.trim() !== '')
    .map(e => ({ top: e.getBoundingClientRect().top, text: e.textContent ?? '' }))
    .sort((a, b) => a.top - b.top)
    .map(r => r.text.replace(/ /g, ' ').replace(/\s*\|\s*/g, ' | ').trim()));
  return rows.join('\n');
}

async function busy(window: Page): Promise<boolean> {
  return window.locator('.monaco-progress-container.active').filter({ visible: true }).count().then(n => n > 0);
}

async function visible(locator: Locator, what: string): Promise<Locator> {
  const target = locator.first();
  await target.waitFor({ state: 'visible', timeout: timeouts.target }).catch(() => { throw targetNotFound(what); });
  return target;
}

async function treeRow(run: Run, rowPath: string[]): Promise<Locator> {
  if (rowPath.length === 0) {
    throw targetNotFound('tree row (empty path)');
  }
  await expandPath(run, rowPath.slice(0, -1));
  return visible(treeItem(run.window, rowPath), `tree row ${rowPath.join(' > ')}`);
}

/**
 * Document rows are named "<prefix-or-folder> <path>, has actions", item rows "<text…> <UID>, has
 * actions": a path segment matches the start of a document row or the UID at the end of an item row.
 */
function treeItem(window: Page, rowPath: string[]): Locator {
  const label = escapeRegExp(rowPath[rowPath.length - 1]);
  const name = new RegExp(`^${label}(\\s|,|$)|\\s${label}(, has actions)?$`);
  return treeLocator(window).getByRole('treeitem', { name, level: rowPath.length });
}

async function expandPath(run: Run, rowPath: string[]): Promise<void> {
  for (let i = 1; i <= rowPath.length; i++) {
    const prefix = rowPath.slice(0, i);
    const row = await visible(treeItem(run.window, prefix), `tree row ${prefix.join(' > ')}`);
    if ((await row.getAttribute('aria-expanded')) === 'false') {
      await row.locator('.monaco-tl-twistie').click(); // the twistie only expands; the row would also open the item
      await row.and(run.window.locator('[aria-expanded="true"]')).waitFor({ timeout: timeouts.target })
        .catch(() => { throw targetNotFound(`expanded tree row ${prefix.join(' > ')}`); });
    }
  }
}

async function pickMenuEntry(window: Page, entry: string): Promise<void> {
  const item = menuLocator(window).getByRole('menuitem', { name: new RegExp(`^${escapeRegExp(entry)}`) });
  // VS Code ignores a click that comes right after the menu opened; hovering focuses the entry and
  // Enter runs it, at any speed.
  await (await visible(item, `menu entry "${entry}"`)).hover();
  await window.keyboard.press('Enter');
  await menuLocator(window).first().waitFor({ state: 'hidden', timeout: timeouts.target })
    .catch(() => { throw targetNotFound(`menu closing after "${entry}"`); });
}

async function runPaletteCommand(window: Page, label: string): Promise<void> {
  await window.keyboard.press('F1');
  await fillQuickInput(window, `>${label}`).catch(() => { throw targetNotFound('Command Palette'); });
  await (await visible(quickInputRow(window, label), `command "${label}"`)).click();
}

async function openFile(run: Run, relative: string): Promise<void> {
  const { window } = run;
  await window.keyboard.press('ControlOrMeta+P');
  // An absolute path opens without waiting for Quick Open's file search index.
  await fillQuickInput(window, path.join(run.workspace, relative)).catch(() => { throw targetNotFound('Quick Open'); });
  const name = path.basename(relative);
  // File rows read "<name> <folder>, file results": unlike command labels, a space may follow the name.
  await visible(window.locator('.quick-input-widget').getByRole('option', { name: new RegExp(`^${escapeRegExp(name)}(?=$|[\\s,])`) }), `file ${relative}`);
  await window.keyboard.press('Enter');
  await visible(window.locator('.part.editor .tab.active').filter({ hasText: name }), `editor tab ${name}`);
}

async function goTo(window: Page, line: number, column: number): Promise<void> {
  await window.keyboard.press('ControlOrMeta+G');
  await fillQuickInput(window, `:${line}:${column}`).catch(() => { throw targetNotFound('Go to Line'); });
  await window.keyboard.press('Enter');
}

/** Turns a closed window into `crashed:`; keeps StepErrors; wraps anything else. */
async function guard<T>(run: Run, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (run.window.isClosed()) {
      throw crashed('the VS Code window closed');
    }
    throw error instanceof StepError ? error : new StepError((error as Error).message.split('\n')[0]);
  }
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
