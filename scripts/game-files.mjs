import { copyFile, lstat, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { gunzipSync } from 'node:zlib';

const payloadName = /^[a-f0-9]{32}\.(?:data|wasm|framework\.js)\.gz$/i;
const templateExtensions = new Set(['.css', '.js', '.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.ico', '.woff', '.woff2', '.ttf']);
const streamingExtensions = new Set([...templateExtensions, '.json', '.bin', '.bundle', '.txt', '.bytes', '.dat', '.csv', '.ogg', '.mp3', '.wav', '.mp4', '.assetbundle']);

function safeRelative(name) {
  if (!name || isAbsolute(name) || name.includes('\\') || /[?#]/.test(name) || name.split('/').some(part => !part || part.startsWith('.'))) {
    throw new Error(`Unsafe or unsupported Unity asset path: ${name}`);
  }
  return name;
}

async function runtimeFile(root, name) {
  safeRelative(name);
  let current = root;
  for (const part of name.split('/')) {
    current = join(current, part);
    const info = await lstat(current);
    if (info.isSymbolicLink()) throw new Error(`Unity runtime files must not be symbolic links: ${name}`);
  }
  const info = await lstat(current);
  if (!info.isFile() || info.size === 0) throw new Error(`Missing or empty Unity runtime file: ${name}`);
  return current;
}

async function collectDirectory(root, directory, extensions) {
  const files = [];
  async function walk(path) {
    let entries;
    try { entries = await readdir(join(root, path), { withFileTypes: true }); }
    catch (error) { if (error.code === 'ENOENT' && path === directory) return; throw error; }
    for (const entry of entries) {
      const name = `${path}/${entry.name}`;
      if (entry.isSymbolicLink()) throw new Error(`Unity runtime files must not be symbolic links: ${name}`);
      // Unity metadata, debugging output and credentials are never website assets.
      if (entry.name.startsWith('.') || /profiler|symbols|\.map$|\.meta$|\.pdb$|service[-_]?account|credential|private[-_]?key/i.test(entry.name)) continue;
      if (entry.isDirectory()) { await walk(name); continue; }
      if (!extensions.has(extname(entry.name).toLowerCase())) continue;
      await runtimeFile(root, name);
      if (extname(entry.name).toLowerCase() === '.json') {
        const text = await readFile(join(root, name), 'utf8');
        if (/"private_key"\s*:|"type"\s*:\s*"service_account"/.test(text)) throw new Error(`Credential JSON must not be deployed: ${name}`);
      }
      files.push(name);
    }
  }
  await walk(directory);
  return files;
}

/** Accept the standard Unity Web template with a release, gzip, hashed payload build. */
export async function inspectGameBuild(source) {
  const root = resolve(source);
  await runtimeFile(root, 'index.html');
  const html = await readFile(join(root, 'index.html'), 'utf8');
  if (/unityProfiler|TemplateData\/profiler\.js|developmentBuild\s*[:=]\s*true|symbolsUrl\s*:/i.test(html)) {
    throw new Error('Development/debug Unity build rejected. Disable Development Build and rebuild.');
  }
  if (/<base\b/i.test(html)) throw new Error('Unity index.html already contains a base URL. Export the standard Unity template.');
  if (!/<head(?:\s[^>]*)?>/i.test(html) || !/createUnityInstance\s*\(/.test(html)) throw new Error('Not a supported Unity Web build index.html.');
  const buildDirectory = html.match(/\b(?:var|let|const)\s+buildUrl\s*=\s*["']([^"']+)["']/)?.[1];
  if (buildDirectory !== 'Build') throw new Error('Expected Unity buildUrl = "Build" in index.html.');
  if (!/\bstreamingAssetsUrl\s*:\s*["']StreamingAssets["']/.test(html)) throw new Error('Expected Unity streamingAssetsUrl = "StreamingAssets" in index.html.');
  const files = new Set(['index.html']);
  const config = {};
  for (const key of ['loaderUrl', 'dataUrl', 'frameworkUrl', 'codeUrl']) {
    const expression = new RegExp(`\\b${key}\\s*[:=]\\s*buildUrl\\s*\\+\\s*["']([^"']+)["']`);
    const suffix = html.match(expression)?.[1];
    if (!suffix?.startsWith('/')) throw new Error(`Cannot resolve Unity ${key} from index.html.`);
    const name = `Build${suffix}`;
    await runtimeFile(root, name);
    config[key] = name;
    files.add(name);
  }
  if (!/\.loader\.js$/.test(config.loaderUrl)) throw new Error('Expected an uncompressed Unity loader.js.');
  for (const key of ['dataUrl', 'frameworkUrl', 'codeUrl']) {
    if (!payloadName.test(config[key].slice('Build/'.length))) {
      throw new Error('Use Gzip compression, disable Decompression Fallback, and enable Name Files As Hashes for release payloads.');
    }
  }
  const loader = await readFile(join(root, config.loaderUrl), 'utf8');
  if (/developmentBuild\s*[:=]\s*true|unityProfiler/i.test(loader)) throw new Error('Development Unity loader rejected.');
  // Validate gzip contents before replacing the previous playable release.
  const wasm = gunzipSync(await readFile(join(root, config.codeUrl)));
  if (!wasm.subarray(0, 8).equals(Buffer.from([0, 97, 115, 109, 1, 0, 0, 0]))) throw new Error('Invalid gzip WebAssembly payload.');
  const data = gunzipSync(await readFile(join(root, config.dataUrl)));
  const dataHeader = Buffer.from('UnityWebData1.0\0');
  if (!data.subarray(0, dataHeader.length).equals(dataHeader)) throw new Error('Invalid gzip Unity data payload.');
  const framework = gunzipSync(await readFile(join(root, config.frameworkUrl))).toString('utf8');
  if (!framework.trim()) throw new Error('Empty Unity JavaScript framework.');

  // Includes the optional splash image in the generated inline style expression.
  for (const match of html.matchAll(/\bbuildUrl\s*\+\s*["'](\/[^"']+)["']/g)) {
    const name = `Build${match[1]}`;
    await runtimeFile(root, name);
    files.add(name);
  }
  const templateFiles = await collectDirectory(root, 'TemplateData', templateExtensions);
  templateFiles.forEach(name => files.add(name));
  for (const match of html.matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const name = match[1];
    if (/^(?:https?:|data:|#)/.test(name)) continue;
    if (!files.has(name)) throw new Error(`Unsupported or missing Unity template asset: ${name}`);
  }
  (await collectDirectory(root, 'StreamingAssets', streamingExtensions)).forEach(name => files.add(name));
  return { root, html, files: [...files].sort(), config };
}

export async function copyGameFiles(build, destination, includeIndex = true) {
  for (const name of build.files) {
    if (!includeIndex && name === 'index.html') continue;
    const output = join(destination, name);
    await mkdir(dirname(output), { recursive: true });
    await copyFile(join(build.root, name), output);
  }
}

/** Delete only a caller-selected direct child, never an arbitrary supplied path. */
export async function clearManagedChild(parent, name) {
  const root = resolve(parent);
  const target = resolve(root, name);
  if (relative(root, target) !== name || !target.startsWith(root + sep) || name.includes('/') || name.includes('\\')) {
    throw new Error('Refusing to clear a path outside the managed output folder.');
  }
  await rm(target, { recursive: true, force: true });
}

export async function buildGame(siteRoot, output) {
  const source = join(siteRoot, 'game');
  try { await lstat(source); }
  catch (error) {
    if (error.code !== 'ENOENT') throw error;
    await clearManagedChild(output, 'game');
    await rm(join(output, 'play.html'), { force: true });
    return false;
  }
  const build = await inspectGameBuild(source);
  await clearManagedChild(output, 'game');
  await copyGameFiles(build, join(output, 'game'), false);
  const html = build.html
    .replace(/<head(?:\s[^>]*)?>/i, '$&\n    <base href="/game/">')
    .replace(/(\b(?:var|let|const)\s+buildUrl\s*=\s*)["']Build["']/, '$1"/game/Build"')
    // Unity resolves StreamingAssets against document.URL, not document.baseURI.
    .replace(/(\bstreamingAssetsUrl\s*:\s*)["']StreamingAssets["']/, '$1"/game/StreamingAssets"');
  await writeFile(join(output, 'play.html'), html, 'utf8');
  return true;
}
