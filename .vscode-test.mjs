import { defineConfig } from '@vscode/test-cli';

// Labeled configs so each suite gets the workspace it needs (or none) without the
// others picking its files up too — each config's `files` glob must stay
// non-overlapping since @vscode/test-cli runs them all by default.
// `npm test` runs them sequentially.
export default defineConfig([
	{
		label: 'unit',
		files: 'out/test/extension.test.js',
	},
	{
		label: 'regressionFixture',
		files: 'out/test/regressionFixture.test.js',
		workspaceFolder: 'testdata/regression',
	},
	{
		// Spec 029: dialog and manifest checks. Needs a workspace folder, no server.
		label: 'emptyFolderBootstrap',
		files: 'out/test/emptyFolderBootstrap.test.js',
		workspaceFolder: 'testdata/regression',
	},
	{
		// Pure geometry + diagram-document persistence. No fixture workspace and no
		// Doorstop server: src/webview/diagram/layout.js is written dual-mode so it
		// loads under plain Node, which is what makes this suite CI-runnable
		// (constitution principle VI).
		label: 'diagramLayout',
		files: 'out/test/diagramLayout.test.js',
	},
	{
		// The Document View's pure text model (spec 019): render / parse / save
		// plan over in-memory snapshots. No fixture workspace, no server.
		label: 'documentViewModel',
		files: 'out/test/documentViewModel.test.js',
	},
	{
		// The status report's pure Markdown/chart builder (spec 021). No fixture
		// workspace, no server, no git.
		label: 'statusReport',
		files: 'out/test/statusReport.test.js',
	},
	{
		// Filter notebooks' pure serializer / result rendering (spec 022). No
		// fixture workspace, no server.
		label: 'filterNotebook',
		files: 'out/test/filterNotebook.test.js',
	},
	{
		// Execution timing's in-memory bookkeeping (spec 023). No fixture
		// workspace, no server.
		label: 'timing',
		files: 'out/test/timing.test.js',
	},
	{
		// Delayed progress notifications (spec 026). No fixture workspace, no server.
		label: 'progress',
		files: 'out/test/progress.test.js',
	},
	{
		// PDF tooling copy / no-overwrite (spec 027). No fixture workspace, no
		// server, no Chromium.
		label: 'pdfExport',
		files: 'out/test/pdfExport.test.js',
	},
	{
		// Needs the fixture workspace (so the extension activates and its CodeLens
		// providers register) but deliberately starts no Doorstop server — lens
		// provision must be a pure text scan.
		label: 'reviewLensScan',
		files: 'out/test/reviewLensScan.test.js',
		workspaceFolder: 'testdata/regression',
	},
	{
		// Declarative menu placement (spec 017, 030): reads package.json only. No
		// fixture workspace, no server.
		label: 'packageMenus',
		files: 'out/test/packageMenus.test.js',
	},
	{
		// Spec 032: background problem checks and reporting modes against a stubbed
		// server. Needs a workspace folder for the mode setting and button commands.
		label: 'problemReporting',
		files: 'out/test/problemReporting.test.js',
		workspaceFolder: 'testdata/regression',
	},
	{
		// Spec 031: toggle button placement (package.json) and disabled tree rows (stubbed
		// server). The tree provider only needs some workspace folder.
		label: 'documentSkip',
		files: 'out/test/documentSkip.test.js',
		workspaceFolder: 'testdata/regression',
	},
	{
		// Server startup against a fake /health (audit-fixes-2026-10). No workspace,
		// no Python.
		label: 'doorstopServer',
		files: 'out/test/doorstopServer.test.js',
	},
	{
		// Spec 016: package check and install with an injected spawn. No workspace,
		// no Python, no network.
		label: 'serverPackageInstall',
		files: 'out/test/serverPackageInstall.test.js',
	},
	{
		// rework-codebase: shared item-file text helpers. Pure, no workspace, no server.
		label: 'itemFile',
		files: 'out/test/itemFile.test.js',
	},
	{
		// Spec 034: folding provider and button, temp fixture, no workspace, no server.
		label: 'headerFolding',
		files: 'out/test/headerFolding.test.js',
	},
	{
		// Spec 035: checkbox toggle on in-memory documents, no workspace, no server.
		label: 'taskToggle',
		files: 'out/test/taskToggle.test.js',
	},
	{
		// Spec 037: quick-entry settings, suggestions and providers on a temp Doorstop
		// folder and untitled documents, stub server. No workspace, no Python.
		label: 'quickEntry',
		files: 'out/test/quickEntry.test.js',
	},
	{
		// Spec 035: paste/drop attachments into a temp document and a fake S3
		// server on port 0. No workspace, no Doorstop server, no network.
		label: 'attachments',
		files: 'out/test/attachments.test.js',
	},
	{
		// Spec 040: issue comments with a fake sign-in (auth) and a fake fetch on a
		// temp Doorstop folder. No workspace, no server, no network.
		label: 'issueComments',
		files: 'out/test/issue*.test.js',
	},
]);
