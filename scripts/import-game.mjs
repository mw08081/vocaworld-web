import { mkdir, rename } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { clearManagedChild, copyGameFiles, inspectGameBuild } from './game-files.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = process.argv[2];
if (process.argv.length !== 3 || !source || !isAbsolute(source)) {
  throw new Error('Usage: npm run import:game -- "C:/absolute/path/to/UnityWebRelease"');
}
const destination = join(root, 'game');
const staging = join(root, '.game-import');
if ([resolve(destination), resolve(staging)].includes(resolve(source))) throw new Error('Choose the Unity export folder, not the website game folder.');
const build = await inspectGameBuild(source);
await clearManagedChild(root, '.game-import');
await mkdir(staging);
try {
  await copyGameFiles(build, staging);
  await clearManagedChild(root, 'game');
  await rename(staging, destination);
} finally {
  await clearManagedChild(root, '.game-import');
}
console.log(`Imported ${build.files.length} release runtime files into game/. Run npm run build to publish /play.`);
