import * as fs from 'node:fs';
import * as path from 'node:path';
import * as vscode from 'vscode';

import { DoorstopApiError, DoorstopServer } from './doorstopServer';
import { MatrixError, MatrixResponse } from './doorstopTypes';
import { measure } from './timing';

/**
 * Test report matrix cells (spec 038) inside filter notebooks. The server parses
 * and evaluates the cell (`POST /matrix`) and checks it while typing
 * (`POST /matrix/check`, outside the request lock); this module turns the
 * answer into a cell output, shows schema hover help and squiggles.
 * Syntax: specs/038-test-report-matrix/contracts/matrix-cell.md.
 */

export const MATRIX_LANGUAGE = 'doorstop-matrix';
export const MATRIX_MIME = 'application/vnd.doorstop.matrix+json';
/** Cell metadata key holding the last result, so it is saved with the notebook (research R10). */
export const MATRIX_OUTPUT_KEY = 'matrixOutput';
const CHECK_DELAY_MS = 500;

/** What the renderer draws and the notebook stores; `query` only when the cell can edit. */
export type MatrixPayload = MatrixResponse & { query?: string };

export function matrixPresets(): Record<string, unknown> {
  return vscode.workspace.getConfiguration('doorstop.matrix').get<Record<string, unknown>>('presets') ?? {};
}

function markdownOutput(markdown: string): vscode.NotebookCellOutput {
  return new vscode.NotebookCellOutput([vscode.NotebookCellOutputItem.text(markdown, 'text/markdown')]);
}

function errorOutput(message: string): vscode.NotebookCellOutput {
  return new vscode.NotebookCellOutput([vscode.NotebookCellOutputItem.error(
    Object.assign(new Error(message), { name: 'Matrix failed', stack: undefined })
  )]);
}

export function formatErrors(errors: MatrixError[]): string {
  return errors.map(e => (e.line ? `Line ${e.line}: ${e.message}` : e.message)).join('\n');
}

/** The cell output for a result: a table, or a sentence saying what matched nothing. */
export function matrixOutput(payload: MatrixPayload): vscode.NotebookCellOutput {
  if (payload.header && payload.columns.length === 0) {
    return markdownOutput(`No repository state matched columns (axes: ${payload.header.axes.join('; ')}).`);
  }
  if (payload.rows.length === 0) {
    return markdownOutput('No item matched the filter.');
  }
  return new vscode.NotebookCellOutput([vscode.NotebookCellOutputItem.json(payload, MATRIX_MIME)]);
}

export interface MatrixRun {
  success: boolean;
  /** Undefined when the run was cancelled: the previous output stays. */
  output?: vscode.NotebookCellOutput;
  payload?: MatrixPayload;
}

export async function runMatrix(
  server: Pick<DoorstopServer, 'request'>,
  query: string,
  signal?: AbortSignal,
  presets: Record<string, unknown> = matrixPresets()
): Promise<MatrixRun> {
  if (!query.trim()) {
    return { success: true, output: markdownOutput('Write a matrix cell, e.g. `columns: {tags: "release/*"}` and `show: result`, then run it.') };
  }
  try {
    const response = await measure('matrix.execute', () =>
      server.request<MatrixResponse>('POST', '/matrix', { query, presets }, { signal }));
    if (response.errors.length > 0) {
      return { success: false, output: errorOutput(formatErrors(response.errors)) };
    }
    const payload: MatrixPayload = { ...response, query: response.editable ? query : undefined };
    return { success: true, output: matrixOutput(payload), payload };
  } catch (error) {
    if (signal?.aborted) {
      return { success: false };
    }
    const message = error instanceof DoorstopApiError
      ? error.message
      : `Doorstop server is not available: ${error instanceof Error ? error.message : String(error)}`;
    return { success: false, output: errorOutput(message) };
  }
}

// --- Schema: hover help and completion keys (FR-017) -------------------------

export interface SchemaNode {
  description?: string;
  examples?: unknown[];
  properties?: Record<string, SchemaNode>;
}

let schema: SchemaNode | undefined;

/** schemas/doorstop-matrix.schema.json, next to dist/ (bundle) and out/ (tests). */
export function matrixSchema(): SchemaNode {
  schema ??= JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'schemas', 'doorstop-matrix.schema.json'), 'utf8')) as SchemaNode;
  return schema;
}

export function schemaNode(keys: string[]): SchemaNode | undefined {
  let node: SchemaNode | undefined = matrixSchema();
  for (const key of keys) {
    node = node?.properties?.[key];
  }
  return node;
}

const KEY_LINE = /^(\s*)(?:-\s+)?([A-Za-z_][\w-]*)\s*:/;

/** The key under the cursor and its parent keys, e.g. ['columns', 'tags']. */
export function keyPath(document: vscode.TextDocument, position: vscode.Position): string[] | undefined {
  const match = KEY_LINE.exec(document.lineAt(position.line).text);
  if (!match) {
    return undefined;
  }
  const start = match[0].indexOf(match[2]);
  if (position.character < start || position.character > start + match[2].length) {
    return undefined;
  }
  const keys = [match[2]];
  let indent = match[1].length;
  for (let line = position.line - 1; line >= 0 && indent > 0; line--) {
    const parent = KEY_LINE.exec(document.lineAt(line).text);
    if (parent && parent[1].length < indent) {
      keys.unshift(parent[2]);
      indent = parent[1].length;
    }
  }
  return keys;
}

export class MatrixHoverProvider implements vscode.HoverProvider {
  provideHover(document: vscode.TextDocument, position: vscode.Position): vscode.Hover | undefined {
    const keys = keyPath(document, position);
    const node = keys ? schemaNode(keys) : undefined;
    if (!keys || !node?.description) {
      return undefined;
    }
    // Plain text from our own schema; not trusted (constitution IX).
    const text = new vscode.MarkdownString(node.description);
    if (node.examples?.length) {
      text.appendMarkdown('\n\nExample: ').appendText(`${keys[keys.length - 1]}: ${JSON.stringify(node.examples[0])}`);
    }
    return new vscode.Hover(text);
  }
}

// --- Squiggles while typing (FR-019) ------------------------------------------

export class MatrixDiagnostics implements vscode.Disposable {
  private readonly timers = new Map<string, NodeJS.Timeout>();

  constructor(
    private readonly server: Pick<DoorstopServer, 'request'>,
    readonly collection: vscode.DiagnosticCollection = vscode.languages.createDiagnosticCollection(MATRIX_LANGUAGE),
    private readonly delay = CHECK_DELAY_MS
  ) { }

  /** Checks the cell once typing pauses; earlier pending checks of it are dropped. */
  schedule(document: vscode.TextDocument): void {
    if (document.languageId !== MATRIX_LANGUAGE) {
      return;
    }
    const key = document.uri.toString();
    clearTimeout(this.timers.get(key));
    this.timers.set(key, setTimeout(() => {
      this.timers.delete(key);
      void this.check(document);
    }, this.delay));
  }

  async check(document: vscode.TextDocument): Promise<void> {
    let errors: MatrixError[];
    try {
      ({ errors } = await this.server.request<{ errors: MatrixError[] }>(
        'POST', '/matrix/check', { query: document.getText(), presets: matrixPresets() }));
    } catch {
      return;  // server not ready: keep what is shown; the next edit checks again
    }
    if (document.isClosed) {
      return;
    }
    this.collection.set(document.uri, errors.map(error => {
      const line = Math.min(Math.max((error.line ?? 1) - 1, 0), document.lineCount - 1);
      const diagnostic = new vscode.Diagnostic(document.lineAt(line).range, error.message, vscode.DiagnosticSeverity.Error);
      diagnostic.source = MATRIX_LANGUAGE;
      return diagnostic;
    }));
  }

  forget(document: vscode.TextDocument): void {
    clearTimeout(this.timers.get(document.uri.toString()));
    this.collection.delete(document.uri);
  }

  dispose(): void {
    this.timers.forEach(timer => clearTimeout(timer));
    this.timers.clear();
    this.collection.dispose();
  }
}

export function registerMatrixCell(context: vscode.ExtensionContext, server: DoorstopServer): void {
  const diagnostics = new MatrixDiagnostics(server);
  context.subscriptions.push(
    diagnostics,
    vscode.languages.registerHoverProvider({ language: MATRIX_LANGUAGE }, new MatrixHoverProvider()),
    vscode.workspace.onDidOpenTextDocument(document => diagnostics.schedule(document)),
    vscode.workspace.onDidChangeTextDocument(event => diagnostics.schedule(event.document)),
    vscode.workspace.onDidCloseTextDocument(document => diagnostics.forget(document))
  );
}
