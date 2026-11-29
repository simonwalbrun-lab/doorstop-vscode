// Notebook output renderer for filter results (spec 022, contracts/notebook-file.md).
// VS Code ignores file: and most command: links in notebook outputs, so the table
// is drawn here and a UID click is posted back to the extension, which opens the
// item. Payload: { columns: string[], items: [{ uid, path, values: string[] }],
// query: string, editable: boolean }. An editable result (spec 036) gets a
// checkbox per row and "Apply to selected", which posts the cell text it was
// run with and the ticked UIDs. DOM is built with textContent only - item text
// is never parsed as HTML.
//
// A test report matrix (spec 038, mime application/vnd.doorstop.matrix+json) is
// drawn by renderMatrix: header line, one row per item, one column per commit,
// cells coloured by validity with the causes in the tooltip, "Copy UIDs".

const STYLE = `
  .doorstop-filter-count { margin: 0 0 6px; font-weight: 600; }
  .doorstop-filter-table { border-collapse: collapse; }
  .doorstop-filter-table th, .doorstop-filter-table td {
    border: 1px solid var(--vscode-panel-border, #8884);
    padding: 2px 8px;
    text-align: left;
    vertical-align: top;
  }
  .doorstop-filter-open {
    margin: 0 6px 6px 0;
    padding: 2px 10px;
    color: var(--vscode-button-foreground);
    background: var(--vscode-button-background);
    border: 1px solid transparent;
    cursor: pointer;
  }
  .doorstop-filter-open:hover { background: var(--vscode-button-hoverBackground); }
  .doorstop-filter-link { color: var(--vscode-textLink-foreground); cursor: pointer; }
  .doorstop-filter-link:hover { text-decoration: underline; }
  .doorstop-filter-link:focus-visible { outline: 1px solid var(--vscode-focusBorder); }
  .doorstop-matrix-valid { background: color-mix(in srgb, var(--vscode-testing-iconPassed) 25%, transparent); }
  .doorstop-matrix-invalid { background: color-mix(in srgb, var(--vscode-editorWarning-foreground) 30%, transparent); }
`;

const MATRIX_MIME = 'application/vnd.doorstop.matrix+json';

function cell(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function checkbox() {
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = true;
  return box;
}

function uidLink(context, uid, path) {
  // Not an <a href="#">: VS Code's notebook webview handles clicks on
  // "#" anchors itself and scrolls the notebook to the top.
  const link = cell('span', uid);
  link.className = 'doorstop-filter-link';
  link.title = path;
  link.role = 'link';
  link.tabIndex = 0;
  const open = () => context.postMessage?.({ type: 'open', path });
  link.addEventListener('click', open);
  link.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      open();
    }
  });
  return link;
}

/** Spec 038: the matrix. Payload: contracts/matrix-api.md plus `query` when editable. */
function renderMatrix(context, payload, element) {
  const { header, columns, rows, editable, query } = payload;
  const style = document.createElement('style');
  style.textContent = STYLE;
  const line = cell('p', `${header.at.slice(0, 7)} · ${header.axes.join('; ')} · ${header.rowCount} ${header.rowCount === 1 ? 'row' : 'rows'}, `
    + `${header.columnCount} ${header.columnCount === 1 ? 'column' : 'columns'} · ${header.evaluatedAt}`);
  line.className = 'doorstop-filter-count';
  line.title = header.at;

  const table = document.createElement('table');
  table.className = 'doorstop-filter-table';
  const head = table.createTHead().insertRow();
  const boxes = [];
  if (editable) {
    const all = checkbox();
    all.title = 'Select all';
    all.addEventListener('change', () => boxes.forEach(box => { box.checked = all.checked; }));
    head.appendChild(document.createElement('th')).appendChild(all);
  }
  head.appendChild(cell('th', 'UID'));
  head.appendChild(cell('th', 'Text'));
  for (const column of columns) {
    const th = head.appendChild(cell('th', column.label));
    th.title = `${column.sha}\n${column.date}`;
  }
  const body = table.createTBody();
  for (const row of rows) {
    const tr = body.insertRow();
    if (editable) {
      const box = checkbox();
      box.title = `Include ${row.uid}`;
      boxes.push(box);
      tr.insertCell().appendChild(box);
    }
    tr.insertCell().appendChild(uidLink(context, row.uid, row.path));
    tr.insertCell().textContent = row.text;
    for (const value of row.cells) {
      const td = tr.insertCell();
      td.textContent = value.value;
      if (value.state === 'valid' || value.state === 'invalid') {
        td.className = `doorstop-matrix-${value.state}`;
        td.setAttribute?.('aria-label', `${value.value}, ${value.state}`);
      }
      if (value.state === 'invalid') {
        td.title = value.causes.join('\n');
      }
    }
  }
  const copy = cell('button', 'Copy UIDs');
  copy.className = 'doorstop-filter-open';
  copy.addEventListener('click', () => context.postMessage?.({ type: 'copy', uids: rows.map(row => row.uid) }));
  const buttons = [copy];
  if (editable) {
    const apply = cell('button', 'Apply to selected');
    apply.className = 'doorstop-filter-open';
    apply.addEventListener('click', () => context.postMessage?.({
      type: 'apply',
      query,
      uids: rows.filter((_row, index) => boxes[index].checked).map(row => row.uid),
    }));
    buttons.push(apply);
  }
  element.append(style, line, ...buttons, table);
}

export const activate = (context) => ({
  renderOutputItem(outputItem, element) {
    if (outputItem.mime === MATRIX_MIME) {
      element.replaceChildren();
      renderMatrix(context, outputItem.json(), element);
      return;
    }
    const { columns, items, query, editable } = outputItem.json();
    element.replaceChildren();

    const style = document.createElement('style');
    style.textContent = STYLE;
    const count = cell('p', `${items.length} ${items.length === 1 ? 'item' : 'items'} matched`);
    count.className = 'doorstop-filter-count';

    const table = document.createElement('table');
    table.className = 'doorstop-filter-table';
    const head = table.createTHead().insertRow();
    // Spec 036: every row starts ticked; the header box ticks or unticks all.
    const boxes = [];
    if (editable) {
      const all = checkbox();
      all.title = 'Select all';
      all.addEventListener('change', () => boxes.forEach(box => { box.checked = all.checked; }));
      head.appendChild(document.createElement('th')).appendChild(all);
    }
    for (const name of ['UID', ...columns]) {
      head.appendChild(cell('th', name));
    }
    const body = table.createTBody();
    for (const item of items) {
      const row = body.insertRow();
      if (editable) {
        const box = checkbox();
        box.title = `Include ${item.uid}`;
        boxes.push(box);
        row.insertCell().appendChild(box);
      }
      row.insertCell().appendChild(uidLink(context, item.uid, item.path));
      for (const value of item.values) {
        row.insertCell().textContent = value;
      }
    }
    // Spec 030: the whole result as one document view (FR-009).
    const openAll = cell('button', 'Open as document');
    openAll.className = 'doorstop-filter-open';
    openAll.addEventListener('click', () => context.postMessage?.({ type: 'openDocument', uids: items.map(item => item.uid) }));
    const buttons = [openAll];
    if (editable) {
      const apply = cell('button', 'Apply to selected');
      apply.className = 'doorstop-filter-open';
      apply.addEventListener('click', () => context.postMessage?.({
        type: 'apply',
        query,
        uids: items.filter((_item, index) => boxes[index].checked).map(item => item.uid),
      }));
      buttons.push(apply);
    }
    element.append(style, count, ...buttons, table);
  },
});
