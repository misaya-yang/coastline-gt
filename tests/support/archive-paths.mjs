// Older before/after fixtures ship the same modules flat. Detect the layout once
// per supplied root; never fall back to old files when a structured build is broken.
import { existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const layouts = new Map();
const oldAssetDirs = { audio:'audio-assets', cars:'car-assets', fx:'fx-assets', lighting:'lighting',
  rally:'rally-assets', rivals:'rival-assets', road:'road-assets', terrain:'terrain-assets', track:'track-assets' };

export function archivePath(relative, base) {
  const root = base instanceof URL ? base : pathToFileURL(resolve(base) + sep);
  if (!layouts.has(root.href)) {
    layouts.set(root.href, !existsSync(new URL('src/', root)) && existsSync(new URL('main.mjs', root)));
  }
  if (!layouts.get(root.href)) return relative;
  const name = relative.replace(/^\.\//, '');
  if (/^src\/[^/]+\/[^/]+\.mjs$/.test(name)) return name.split('/').at(-1);
  return name.replace(/^assets\/([^/]+)(?=\/|$)/, (prefix, key) => oldAssetDirs[key] ?? prefix);
}

export function archiveURL(relative, base) {
  const root = base instanceof URL ? base : pathToFileURL(resolve(base) + sep);
  return new URL(archivePath(relative, root), root);
}
