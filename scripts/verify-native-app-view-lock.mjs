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
    throw new Error(`Locked native app view file is missing: ${relPath}`);
  }
  const buf = fs.readFileSync(fullPath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length
  };
}

function collectSourceFiles(dirPath, out = []) {
  if (!fs.existsSync(dirPath)) return out;
  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const full = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      collectSourceFiles(full, out);
    } else if (/\.(kt|java|xml)$/i.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const lockRelPath = 'android/app/native-app-view-lock.json';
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

const androidSrcRoot = path.join(repoRoot, 'android/app/src');
const forbiddenPatterns = lock.forbiddenWebViewPatterns || [];
for (const filePath of collectSourceFiles(androidSrcRoot)) {
  const content = fs.readFileSync(filePath, 'utf8');
  const rel = path.relative(repoRoot, filePath).replace(/\\/g, '/');
  for (const pattern of forbiddenPatterns) {
    if (content.includes(pattern)) {
      failures.push(`Forbidden WebView usage ("${pattern}") found in ${rel}`);
    }
  }
}

for (const contract of lock.requiredContracts || []) {
  const fullPath = path.join(repoRoot, contract.file);
  if (!fs.existsSync(fullPath)) {
    failures.push(`Missing required contract file: ${contract.file}`);
    continue;
  }
  const contents = fs.readFileSync(fullPath, 'utf8');
  for (const snippet of contract.mustContain || []) {
    if (!contents.includes(snippet)) {
      failures.push(`${contract.file} must contain "${snippet}"`);
    }
  }
}

if (failures.length > 0) {
  console.error('NATIVE ANDROID APP VIEW & GITHUB LOCK VERIFICATION FAILED:');
  for (const failure of failures) {
    console.error(` - ${failure}`);
  }
  console.error(
    'The pure native Android Jetpack Compose view and FARAUWA1/kamweflex.com GitHub connection are permanently locked. Do not replace them with a WebView or alter locked files.'
  );
  process.exit(1);
}

console.log(
  `Native Android app view & GitHub connection lock verified (${Object.keys(lock.files || {}).length} locked files intact, 0 WebView patterns).`
);
