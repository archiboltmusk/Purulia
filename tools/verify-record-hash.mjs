#!/usr/bin/env node
/**
 * Generate or verify a SHA-256 hash manifest over record/ so citizens and
 * journalists can prove no public record file was quietly edited or deleted.
 *
 * Usage:
 *   node tools/verify-record-hash.mjs           # writes record/MANIFEST.sha256.json
 *   node tools/verify-record-hash.mjs --verify  # checks files against existing manifest
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const RECORD_DIR = path.resolve(process.cwd(), 'record');
const MANIFEST_PATH = path.join(RECORD_DIR, 'MANIFEST.sha256.json');
const VERIFY = process.argv.includes('--verify');

function listFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listFiles(full));
    } else if (entry.isFile() && entry.name !== 'MANIFEST.sha256.json') {
      out.push(full);
    }
  }
  return out.sort();
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

if (!fs.existsSync(RECORD_DIR)) {
  console.error('record/ directory not found.');
  process.exit(1);
}

const files = listFiles(RECORD_DIR);
const hashes = {};
for (const f of files) {
  const rel = path.relative(RECORD_DIR, f).replaceAll(path.sep, '/');
  hashes[rel] = sha256File(f);
}

const rootHash = crypto
  .createHash('sha256')
  .update(Object.entries(hashes).map(([k, v]) => `${v}  ${k}`).join('\n'))
  .digest('hex');

if (VERIFY) {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error('No MANIFEST.sha256.json found. Run without --verify first.');
    process.exit(1);
  }
  const saved = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  let ok = true;
  if (saved.root_sha256 !== rootHash) {
    console.error(`ROOT HASH MISMATCH: expected ${saved.root_sha256}, got ${rootHash}`);
    ok = false;
  }
  for (const [rel, expected] of Object.entries(saved.files || {})) {
    if (!(rel in hashes)) {
      console.error(`MISSING: ${rel}`);
      ok = false;
    } else if (hashes[rel] !== expected) {
      console.error(`MODIFIED: ${rel}`);
      ok = false;
    }
  }
  if (!ok) process.exit(1);
  console.log(`OK: ${Object.keys(hashes).length} files verified (root ${rootHash.slice(0, 12)}…).`);
} else {
  const manifest = {
    generated_at: new Date().toISOString(),
    file_count: Object.keys(hashes).length,
    root_sha256: rootHash,
    files: hashes,
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n');
  console.log(`Wrote ${MANIFEST_PATH} (${manifest.file_count} files, root ${rootHash.slice(0, 12)}…).`);
}
