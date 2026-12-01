import { observe, perform, type Action } from '../harness/api.ts';
import { expect, expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-009
test('actions and observations outside the harness are refused before anything happens', async ({ run }) => {
  const refused: Action[] = [
    { kind: 'command.run', id: 'workbench.action.terminal.new' }, // a shell
    { kind: 'key.press', key: 'Control+Backquote' as never }, // the terminal's shortcut
    { kind: 'editor.open', path: '../../package.json' },
    { kind: 'editor.open', path: run.dir }, // absolute
  ];
  for (const action of refused) {
    await expect(perform(run, action), JSON.stringify(action)).rejects.toThrow(/^not allowed: /);
  }
  await expect(observe(run, { area: 'file', path: '../../package.json' })).rejects.toThrow(/^not allowed: /);
  await expect(observe(run, { area: 'file', path: run.dir })).rejects.toThrow(/^not allowed: /);
  // Nothing was opened: no editor, no terminal.
  await expectObservation(run, { area: 'editor' }, '');
  await expect(run.window.locator('.terminal-wrapper')).toHaveCount(0);
});
