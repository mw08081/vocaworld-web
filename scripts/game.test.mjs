import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { cp, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';
import test from 'node:test';
import { buildGame, inspectGameBuild } from './game-files.mjs';
import { createPreviewServer } from './preview.mjs';

const execute = promisify(execFile);
const scriptDirectory = fileURLToPath(new URL('./', import.meta.url));
const hash = '0123456789abcdef0123456789abcdef';
const wasmName = `Build/${hash}.wasm.gz`;
const releaseHtml = `<!doctype html><html><head><link rel="stylesheet" href="TemplateData/style.css"></head><body>
<script>var buildUrl = "Build"; var loaderUrl = buildUrl + "/release.loader.js";
var config = { dataUrl: buildUrl + "/${hash}.data.gz", frameworkUrl: buildUrl + "/${hash}.framework.js.gz",
codeUrl: buildUrl + "/${hash}.wasm.gz", streamingAssetsUrl: "StreamingAssets" };
createUnityInstance(document.createElement("canvas"), config);</script></body></html>`;

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'vocaworld-game-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const source = join(root, 'release');
  await mkdir(join(source, 'Build'), { recursive: true });
  await mkdir(join(source, 'TemplateData'));
  await writeFile(join(source, 'index.html'), releaseHtml);
  await writeFile(join(source, 'Build/release.loader.js'), 'function createUnityInstance() {}');
  await writeFile(join(source, 'TemplateData/style.css'), 'body { margin: 0; }');
  await writeFile(join(source, `Build/${hash}.data.gz`), gzipSync(Buffer.from('UnityWebData1.0\0fixture')));
  await writeFile(join(source, `Build/${hash}.framework.js.gz`), gzipSync('function unityFramework() {}'));
  await writeFile(join(source, wasmName), gzipSync(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])));
  return { root, source };
}

test('import CLI keeps only release runtime files and build serves /play with a stable asset base', async t => {
  const { root, source } = await fixture(t);
  const site = join(root, 'site');
  await mkdir(site);
  await cp(scriptDirectory, join(site, 'scripts'), { recursive: true });
  await writeFile(join(source, '.env'), 'SECRET=do-not-publish');
  await writeFile(join(source, 'Build/release.symbols.json'), '{"debug":true}');
  await writeFile(join(source, 'TemplateData/profiler.js'), 'debug only');
  await mkdir(join(source, 'StreamingAssets'));
  await writeFile(join(source, 'StreamingAssets/settings.json'), '{"volume":1}');
  await writeFile(join(source, 'StreamingAssets/settings.json.meta'), 'editor only');
  await execute(process.execPath, [join(site, 'scripts/import-game.mjs'), source]);
  await assert.rejects(readFile(join(site, 'game/.env')));
  await assert.rejects(readFile(join(site, 'game/Build/release.symbols.json')));
  await assert.rejects(readFile(join(site, 'game/TemplateData/profiler.js')));
  await assert.rejects(readFile(join(site, 'game/StreamingAssets/settings.json.meta')));
  assert.equal(await readFile(join(site, 'game/StreamingAssets/settings.json'), 'utf8'), '{"volume":1}');
  const output = join(site, 'dist');
  await mkdir(output);
  await writeFile(join(output, 'index.html'), '<h1>Existing homepage</h1>');
  await mkdir(join(output, 'game'));
  await writeFile(join(output, 'game/stale.js'), 'old release');
  assert.equal(await buildGame(site, output), true);
  assert.match(await readFile(join(output, 'play.html'), 'utf8'), /<base href="\/game\/">/);
  assert.match(await readFile(join(output, 'play.html'), 'utf8'), /buildUrl = "\/game\/Build"/);
  assert.match(await readFile(join(output, 'play.html'), 'utf8'), /streamingAssetsUrl: "\/game\/StreamingAssets"/);
  assert.equal(await readFile(join(output, 'index.html'), 'utf8'), '<h1>Existing homepage</h1>');
  await assert.rejects(readFile(join(output, 'game/stale.js')));
  await assert.rejects(readFile(join(output, 'game/index.html')));

  const server = createPreviewServer(output);
  t.after(() => new Promise(resolve => server.close(resolve)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = `http://127.0.0.1:${server.address().port}`;
  const play = await fetch(`${base}/play`);
  assert.equal(play.status, 200);
  assert.equal(play.headers.get('cache-control'), 'no-cache');
  assert.match(play.headers.get('content-type'), /^text\/html/);
  assert.match(await play.text(), /<base href="\/game\/">/);
  const wasm = await fetch(`${base}/game/${wasmName}`);
  assert.equal(wasm.status, 200);
  assert.equal(wasm.headers.get('content-type'), 'application/wasm');
  assert.equal(wasm.headers.get('content-encoding'), 'gzip');
  assert.match(wasm.headers.get('cache-control'), /immutable/);
  assert.deepEqual(Buffer.from(await wasm.arrayBuffer()), Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]));
  const loader = await fetch(`${base}/game/Build/release.loader.js`);
  assert.equal(loader.headers.get('cache-control'), 'no-cache');
  assert.equal((await fetch(`${base}/game/.env`)).status, 404);
  assert.equal((await fetch(`${base}/game/Build/missing.wasm.gz`)).status, 404);
  const streaming = await fetch(new URL('/game/StreamingAssets/settings.json', `${base}/play`));
  assert.equal(streaming.status, 200);
  assert.deepEqual(await streaming.json(), { volume: 1 });

  // Invalid imports are checked before the previous valid game is replaced.
  await writeFile(join(source, 'index.html'), releaseHtml.replace('<head>', '<head><script src="TemplateData/profiler.js"></script>'));
  await assert.rejects(execute(process.execPath, [join(site, 'scripts/import-game.mjs'), source]), /Development\/debug Unity build rejected/);
  assert.equal(await readFile(join(site, 'game/index.html'), 'utf8'), releaseHtml);
});

test('missing payload and invalid compressed data fail validation', async t => {
  const { source } = await fixture(t);
  await writeFile(join(source, wasmName), gzipSync('not wasm'));
  await assert.rejects(inspectGameBuild(source), /Invalid gzip WebAssembly/);
  await rm(join(source, wasmName));
  await assert.rejects(inspectGameBuild(source), /ENOENT/);
});

test('unhashed payloads and unsafe build paths are refused', async t => {
  const { source } = await fixture(t);
  await writeFile(join(source, 'Build/release.wasm.gz'), gzipSync(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0])));
  await writeFile(join(source, 'index.html'), releaseHtml.replace(`${hash}.wasm.gz`, 'release.wasm.gz'));
  await assert.rejects(inspectGameBuild(source), /Name Files As Hashes/);
  await writeFile(join(source, 'index.html'), releaseHtml.replace('/release.loader.js', '/../private.js'));
  await assert.rejects(inspectGameBuild(source), /Unsafe or unsupported/);
});

test('credentials in StreamingAssets cannot enter the deployment', async t => {
  const { source } = await fixture(t);
  await mkdir(join(source, 'StreamingAssets'));
  await writeFile(join(source, 'StreamingAssets/settings.json'), '{"private_key":"do-not-publish"}');
  await assert.rejects(inspectGameBuild(source), /Credential JSON must not be deployed/);
});
