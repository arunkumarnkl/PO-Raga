// Builds the Cloudflare static website without publishing unrelated repository files.
// Source data remains in GitHub; this copies only the browser assets that Menu Studio needs.
import { copyFile, mkdir, rm, stat } from 'node:fs/promises';
import { join, dirname } from 'node:path';

const root = process.cwd();
const output = join(root, 'dist', 'menustudio');
const allowed = [
  'index.html','master-batch.js','master-batch.css',
  'meal-workspace.js',
  'meal-workspace.css',
  'workspace-mode.js',
  'basic-mode.js','basic-mode.css',
  'workspace-mode.css','event-sections.js',
  'security.css',
  'security-app.js',
  'role-invitations.js',
  'preprint-editor.js',
  'batch-print.js',
  'ai-borders.js',
  'dietary-status.js',
  'allergen-labels.js',
  'dietary-logo-admin.js',
  'excel-merge.js',
  'github-sync-config.js',
  'database/allergens.json',
  'database/venues.json',
  'assets/company-logo.png',
  'themes/gallery.json',
];
// Clear old assets before each build: removing a source must also remove it from a release.
await rm(output, { recursive: true, force: true });
for (const relative of allowed) {
  const src = join(root, relative);
  const dst = join(output, relative);
  await stat(src); // Fail rather than silently deploy an incomplete site.
  await mkdir(dirname(dst), { recursive: true });
  await copyFile(src, dst);
  console.log('Included:', relative);
}
console.log('Menu Studio static site prepared:', output);
