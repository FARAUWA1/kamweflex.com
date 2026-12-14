import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..');

function sha256File(relPath) {
  const fullPath = path.join(repoRoot, relPath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Locked feature file is missing: ${relPath}`);
  }
  const buf = fs.readFileSync(fullPath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length
  };
}

const lockRelPath = 'android/app/visual-music-player-lock.json';
const lockFullPath = path.join(repoRoot, lockRelPath);
if (!fs.existsSync(lockFullPath)) {
  console.error(`ERROR: Missing ${lockRelPath}`);
  process.exit(1);
}

const lock = JSON.parse(fs.readFileSync(lockFullPath, 'utf8'));
const failures = [];

for (const [relPath, expected] of Object.entries(lock.files || {})) {
  try {
    const actual = sha256File(relPath);
    if (actual.sha256 !== expected.sha256 || actual.bytes !== expected.bytes) {
      failures.push(
        `SHA-256 mismatch for ${relPath}: expected ${expected.sha256} (${expected.bytes} bytes), got ${actual.sha256} (${actual.bytes} bytes)`
      );
    }
  } catch (err) {
    failures.push(err instanceof Error ? err.message : String(err));
  }
}

for (const reqCall of lock.requiredCallSites || []) {
  const fullPath = path.join(repoRoot, reqCall.file);
  if (!fs.existsSync(fullPath)) {
    failures.push(`Missing required caller file: ${reqCall.file}`);
    continue;
  }
  const contents = fs.readFileSync(fullPath, 'utf8');
  for (const snippet of reqCall.mustContain || []) {
    if (!contents.includes(snippet)) {
      failures.push(`${reqCall.file} must contain "${snippet}"`);
    }
  }
}

if (failures.length > 0) {
  console.error('VISUAL MUSIC & FULL PLAYER LOCK VERIFICATION FAILED:');
  for (const failure of failures) {
    console.error(` - ${failure}`);
  }
  console.error('The portrait Visual Music pager and Showcase Music Player are locked. Do not modify them unless explicitly requested.');
  process.exit(1);
}

console.log(`Visual Music & Full Player lock verified (${Object.keys(lock.files || {}).length} locked files intact).`);
