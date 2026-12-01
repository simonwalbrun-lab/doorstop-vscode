// The MCP server, driven the way an agent would drive it (contracts/mcp-tools.md).
import { expect, test } from '@playwright/test';
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as readline from 'node:readline';
import { repo } from '../harness/config.ts';
import { readScript, replay } from '../harness/script.ts';

interface Response { id: number; result?: Record<string, unknown>; error?: { code: number; message: string } }

/** A JSON-RPC client over the server's stdio, plus the step script path it prints to stderr. */
function startServer() {
  const server: ChildProcessWithoutNullStreams = spawn(process.execPath, ['e2e/mcp/server.ts', '--fixture', 'regression', '--goal', 'test'], { cwd: repo });
  const pending = new Map<number, (r: Response) => void>();
  readline.createInterface({ input: server.stdout }).on('line', line => {
    const response = JSON.parse(line) as Response;
    pending.get(response.id)?.(response);
  });
  let stderr = '';
  server.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString(); });
  let nextId = 1;
  const request = (method: string, params: unknown = {}) => new Promise<Response>(resolve => {
    const id = nextId++;
    pending.set(id, resolve);
    server.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  });
  /** A tool call: the parsed JSON result, or the error text when isError. */
  const call = async (name: string, args: unknown) => {
    const { result } = await request('tools/call', { name, arguments: args });
    const text = (result?.content as { text: string }[])[0].text;
    return result?.isError ? { error: text } : JSON.parse(text) as Record<string, unknown>;
  };
  const scriptFile = () => /step script: (.+)/.exec(stderr)?.[1].trim();
  const stop = () => new Promise<void>(resolve => {
    server.once('exit', () => resolve());
    server.stdin.end(); // the server closes VS Code and exits when stdin closes
  });
  return { request, call, scriptFile, stop };
}

// Spec 041 FR-009
test('the server offers exactly act, observe and report_finding', async () => {
  const server = startServer();
  try {
    const init = await server.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    expect(init.result?.capabilities).toEqual({ tools: {} });
    const list = await server.request('tools/list');
    expect((list.result?.tools as { name: string }[]).map(t => t.name).sort()).toEqual(['act', 'observe', 'report_finding']);
    expect((await server.request('resources/list')).error?.code).toBe(-32601);
  } finally {
    await server.stop();
    const file = server.scriptFile();
    if (file) {
      fs.rmSync(file); // written at start-up, so even a run without tool calls leaves a script
    }
  }
});

// Spec 041 FR-009, FR-010, FR-011, FR-012, FR-013
test('a run is recorded as it goes, findings mark their checks, and the script replays', async ({}, testInfo) => {
  const server = startServer();
  let file: string | undefined;
  try {
    await server.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } });
    expect(await server.call('act', { action: { kind: 'tree.contextMenu', path: ['workspace'], entry: 'Doorstop: Add Item' } }))
      .toEqual({ step: 1, ok: true });
    // Refused input is an error result and is not recorded (FR-009).
    expect((await server.call('act', { action: { kind: 'command.run', id: 'workbench.action.terminal.new' } })).error).toMatch(/^not allowed: /);
    expect((await server.call('act', { action: { kind: 'tree.fly' } })).error).toMatch(/unknown kind/);

    // Like an agent, observe the file until the server has written it.
    let observed: Record<string, unknown>;
    do {
      observed = await server.call('observe', { observation: { area: 'file', path: 'REQ-011.yml' } });
    } while (observed.value === '<missing>');
    const fileRef = observed.ref as string;
    expect(fileRef).toMatch(/^s1\.o\d+$/);
    expect(await server.call('observe', { observation: { area: 'tree' } })).toMatchObject({ ref: expect.stringMatching(/^s1\.o\d+$/) as unknown });

    // The script is complete at every moment of the run (FR-011): read it while the server still runs.
    file = server.scriptFile();
    expect(file).toBeTruthy();
    let script = readScript(file!);
    expect(script.goal).toBe('test');
    expect(script.steps).toHaveLength(1);
    expect(script.steps[0].observations.every(o => !o.check)).toBe(true);

    // A finding marks exactly the observations it rests on (FR-010, FR-013).
    expect(await server.call('report_finding', { description: 'Add Item writes an empty item', checks: [fileRef] }))
      .toEqual({ finding: 1, steps: '1-1' });
    expect((await server.call('report_finding', { description: 'x', checks: ['s9.o9'] })).error).toMatch(/s9\.o9/);
    script = readScript(file!);
    expect(script.steps[0].observations.filter(o => o.check)).toEqual([expect.objectContaining({ area: 'file', path: 'REQ-011.yml' })]);
    expect(script.findings).toEqual([{ description: 'Add Item writes an empty item', checks: [fileRef] }]);
  } finally {
    await server.stop();
  }
  // Replayed without the AI, the finding reproduces (FR-012, SC-003).
  await replay(file!, testInfo);
  fs.rmSync(file!);
  expect(path.dirname(file!)).toBe(path.join(repo, 'e2e', 'runs'));
});
