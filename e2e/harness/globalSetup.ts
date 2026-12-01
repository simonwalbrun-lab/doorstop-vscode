// Spec 041: download VS Code and build the extensions cache once, before any test (research R2).
// Tests read E2E_VSCODE_EXE and E2E_EXTENSIONS_CACHE, which Playwright passes on to the workers.
import { downloadAndUnzipVSCode, resolveCliArgsFromVSCodeExecutablePath } from '@vscode/test-electron';
import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { pythonExtension, pythonPath, repo, unwantedPackMembers, vscodeVersion } from './config.ts';

export default async function globalSetup(): Promise<void> {
  pythonPath(); // fail before a 150 MB download when the interpreter is missing
  const exe = await downloadAndUnzipVSCode(vscodeVersion);
  // Named after the resolved version, so a new "stable" gets a new cache. @vscode/test-electron names
  // its download folder after it (vscode-win32-x64-archive-1.148.0, vscode-linux-x64-1.148.0); the
  // product's package.json moves between releases.
  const version = /(\d+\.\d+\.\d+)$/.exec(path.basename(path.dirname(exe)))?.[1];
  if (!version) {
    throw new Error(`cannot tell the VS Code version from ${exe}`);
  }
  const cache = path.join(repo, 'e2e', '.cache', `extensions-${version}`);
  if (!fs.existsSync(cache)) {
    buildCache(exe, cache);
  }
  process.env.E2E_VSCODE_EXE = exe;
  process.env.E2E_EXTENSIONS_CACHE = cache;
}

function buildCache(exe: string, cache: string): void {
  // Built next to the cache and renamed at the end, so an interrupted setup never leaves a half cache.
  const tmp = `${cache}.tmp`;
  fs.rmSync(tmp, { recursive: true, force: true });
  const [cli, ...cliArgs] = resolveCliArgsFromVSCodeExecutablePath(exe);
  const base = [...cliArgs.filter(a => !a.startsWith('--extensions-dir') && !a.startsWith('--user-data-dir')), '--extensions-dir', tmp];
  runCli(cli, [...base, '--install-extension', pythonExtension]);
  runCli(cli, [...base, ...unwantedPackMembers.flatMap(id => ['--uninstall-extension', id])]);
  // Uninstall only lists folders in .obsolete (and on 1.97.0 not even all of them): keep exactly
  // the folders extensions.json lists.
  const listed = new Set((JSON.parse(fs.readFileSync(path.join(tmp, 'extensions.json'), 'utf-8')) as { relativeLocation: string }[])
    .map(e => e.relativeLocation));
  for (const entry of fs.readdirSync(tmp, { withFileTypes: true })) {
    if (entry.isDirectory() && !listed.has(entry.name)) {
      fs.rmSync(path.join(tmp, entry.name), { recursive: true, force: true });
    }
  }
  fs.rmSync(path.join(tmp, '.obsolete'), { force: true });
  fs.renameSync(tmp, cache);
  console.log(`extensions cache ${cache}: ${[...listed].join(', ')}`);
}

function runCli(cli: string, args: string[]): void {
  // The CLI is a .cmd on Windows, which Node only spawns through a shell; the shell does not quote.
  const win = process.platform === 'win32';
  const quote = (s: string) => (win ? `"${s}"` : s);
  const result = spawnSync(quote(cli), args.map(quote), { encoding: 'utf-8', shell: win });
  if (result.status !== 0) {
    throw new Error(`VS Code CLI failed (${result.status}): ${args.join(' ')}\n${result.stdout}\n${result.stderr}`);
  }
}
