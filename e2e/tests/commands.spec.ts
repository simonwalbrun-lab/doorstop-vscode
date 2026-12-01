import { labelPattern, perform } from '../harness/api.ts';
import { expect, expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004: palette and quick pick entries are matched by their whole label, never a prefix.
test('a label matches its own entry, with description or keybinding, but not a longer one', () => {
  const p = labelPattern('Notebook: Execute Cell');
  expect(p.test('Notebook: Execute Cell')).toBe(true);
  expect(p.test('Notebook: Execute CellCtrl+Alt+Enter')).toBe(true);
  expect(p.test('notebook: execute cell')).toBe(true); // case differs between VS Code versions
  expect(p.test('Notebook: Execute Cell and Below')).toBe(false);
  expect(labelPattern('REQ').test('REQ, <workspace>/.doorstop.yml')).toBe(true);
  expect(labelPattern('REQ').test('REQX, <workspace>/x/.doorstop.yml')).toBe(false);
});

// Spec 041 FR-004, FR-005, FR-008
test('a command with a quick pick opens the picked document; Escape closes a quick pick', async ({ run }) => {
  await perform(run, { kind: 'command.run', id: 'doorstop.openDocumentView' });
  await expectObservation(run, { area: 'quickInput' }, /listbox "Select a Doorstop document"[\s\S]*option "ARCH, <workspace>\/children\/ARCH\/\.doorstop\.yml"/);
  await perform(run, { kind: 'key.press', key: 'Escape' });
  await expectObservation(run, { area: 'quickInput' }, '');

  await perform(run, { kind: 'command.run', id: 'doorstop.openDocumentView' });
  await perform(run, { kind: 'quickpick.pick', label: 'REQ' });
  await expectObservation(run, { area: 'editor' }, /^<!-- doorstop document REQ · keep this line -->$/m);
});

// Spec 041 FR-004, FR-005, FR-008
test('a command with input boxes links two items', async ({ run }) => {
  await perform(run, { kind: 'command.run', id: 'doorstop.link' });
  await expectObservation(run, { area: 'quickInput' }, /Enter parent item UID/);
  await perform(run, { kind: 'input.type', text: 'REQ-001' });
  await expectObservation(run, { area: 'quickInput' }, /Enter child item UID/);
  await perform(run, { kind: 'input.type', text: 'REQ-002' });
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^links:\n- REQ-001: \S+$/m);
});

// Spec 041 FR-004, FR-005, FR-008
test('a modal confirmation is answered through dialog.pick', async ({ run }) => {
  await perform(run, { kind: 'tree.contextMenu', path: ['workspace'], entry: 'Open as document' });
  await expectObservation(run, { area: 'editor' }, /^The system shall have minimal text\.$/m);
  await perform(run, { kind: 'editor.type', line: 11, column: 36, text: ' Unsaved.' });
  await expectObservation(run, { area: 'editor' }, /^The system shall have minimal text\. Unsaved\.$/m);
  // "Reload from disk" on unsaved edits asks "discard them and reload from disk?" (spec 019).
  await perform(run, { kind: 'codelens.click', title: 'Reload from disk' });
  await perform(run, { kind: 'dialog.pick', button: 'Discard my edits' });
  await expectObservation(run, { area: 'editor' }, /^The system shall have minimal text\.$/m);
  await expectObservation(run, { area: 'file', path: 'REQ-002.yml' }, /^ {2}The system shall have minimal text\.$/m);
});
