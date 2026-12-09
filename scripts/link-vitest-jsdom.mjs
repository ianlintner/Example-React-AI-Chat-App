/**
 * Vitest resolves its optional `jsdom` environment from the workspace root,
 * while npm installs that devDependency under apps/web. Create the link when
 * needed so `npm test` works after a clean `npm ci` on all npm versions.
 * No package versions change; this is install-layout plumbing only.
 */
import { existsSync, mkdirSync, symlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const target = resolve(root, 'apps/web/node_modules/jsdom');
const link = resolve(root, 'node_modules/jsdom');

if (existsSync(target) && !existsSync(link)) {
  mkdirSync(dirname(link), { recursive: true });
  symlinkSync(target, link, 'dir');
}
