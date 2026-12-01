import { perform } from '../harness/api.ts';
import { expectObservation, test } from '../harness/fixture.ts';

// Spec 041 FR-004, FR-005, FR-008
test('hovering a link shows the linked item', async ({ run }) => {
  await perform(run, { kind: 'editor.open', path: 'children/ARCH/ARCH-001.yml' });
  await expectObservation(run, { area: 'editor' }, /^- REQ-001: \S+$/m);
  // Line 6 is "- REQ-001: <stamp>"; column 4 is inside the UID.
  await perform(run, { kind: 'hover.open', line: 6, column: 4 });
  await expectObservation(run, { area: 'hover' }, /heading "📋 Target Item: REQ-001"[\s\S]*stable link target/);
});
