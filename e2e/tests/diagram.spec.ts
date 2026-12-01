import { perform } from '../harness/api.ts';
import { expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('the diagram webview shows its controls and reacts to a click', async ({ run }) => {
  await perform(run, { kind: 'editor.open', path: 'diagram.doorstop.json' });
  // Nodes are drawn on a canvas (vis-network) and have no accessible names; the controls and the
  // legend are the webview's readable content.
  await expectObservation(run, { area: 'webview', title: 'diagram.doorstop.json' }, /button "Show Headings"[\s\S]*text: ARCH EMPTY MD REQ/);
  await perform(run, { kind: 'webview.click', title: 'diagram.doorstop.json', role: 'button', name: 'Show Headings' });
  await expectObservation(run, { area: 'webview', title: 'diagram.doorstop.json' }, /button "Hide Headings"/);
});
