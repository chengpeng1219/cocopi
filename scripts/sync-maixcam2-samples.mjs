import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const sourceRoot = path.resolve('maixcam2-block-kit/samples');
const targetRoot = path.resolve('public/maixcam2-block-kit/samples');
const checkOnly = process.argv.includes('--check');

function listFiles(root) {
  if (!fs.existsSync(root)) return [];
  const files = [];
  const walk = (directory) => {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(absolute);
      } else if (entry.isFile()) {
        files.push(path.relative(root, absolute).replaceAll('\\', '/'));
      }
    }
  };
  walk(root);
  return files.sort();
}

function digest(filename) {
  return createHash('sha256').update(fs.readFileSync(filename)).digest('hex');
}

const sourceFiles = listFiles(sourceRoot);
const targetFiles = new Set(listFiles(targetRoot));
const staleFiles = [...targetFiles].filter(
  (filename) => !sourceFiles.includes(filename)
);
const changedFiles = sourceFiles.filter((filename) => {
  if (!targetFiles.has(filename)) return true;
  return (
    digest(path.join(sourceRoot, filename)) !==
    digest(path.join(targetRoot, filename))
  );
});

if (checkOnly) {
  if (staleFiles.length || changedFiles.length) {
    console.error(
      `MaixCAM2 samples are out of sync (${changedFiles.length} changed, ${staleFiles.length} stale).`
    );
    for (const filename of [...changedFiles, ...staleFiles]) {
      console.error(`  ${filename}`);
    }
    process.exitCode = 1;
  } else {
    console.log(`MaixCAM2 samples are in sync (${sourceFiles.length} files).`);
  }
} else {
  for (const filename of staleFiles) {
    fs.rmSync(path.join(targetRoot, filename), { force: true });
  }
  for (const filename of sourceFiles) {
    const source = path.join(sourceRoot, filename);
    const target = path.join(targetRoot, filename);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    if (
      !targetFiles.has(filename) ||
      digest(source) !== digest(target)
    ) {
      fs.copyFileSync(source, target);
    }
  }
  console.log(
    `Synced ${sourceFiles.length} MaixCAM2 samples from maixcam2-block-kit/samples.`
  );
}
