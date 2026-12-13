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
    throw new Error(`Locked Android launcher icon file is missing: ${relPath}`);
  }
  const buf = fs.readFileSync(fullPath);
  return {
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length,
    buf
  };
}

const lockRelPath = 'android/app/launcher-icon-lock.json';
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

const manifestPath = path.join(repoRoot, 'android/app/src/main/AndroidManifest.xml');
const manifestXml = fs.readFileSync(manifestPath, 'utf8');
if (!manifestXml.includes(`android:icon="${lock.requiredManifestIcon}"`)) {
  failures.push(`AndroidManifest.xml must declare android:icon="${lock.requiredManifestIcon}"`);
}
if (!manifestXml.includes(`android:roundIcon="${lock.requiredManifestRoundIcon}"`)) {
  failures.push(`AndroidManifest.xml must declare android:roundIcon="${lock.requiredManifestRoundIcon}"`);
}

const themesPath = path.join(repoRoot, 'android/app/src/main/res/values/themes.xml');
const themesXml = fs.readFileSync(themesPath, 'utf8');
if (!themesXml.includes(`<color name="ic_launcher_background">${lock.requiredBackgroundColor}</color>`)) {
  failures.push(`themes.xml must define <color name="ic_launcher_background">${lock.requiredBackgroundColor}</color>`);
}

const staleScaledPath = path.join(repoRoot, 'android/app/src/main/res/drawable/ic_launcher_foreground_scaled.xml');
if (fs.existsSync(staleScaledPath)) {
  failures.push('Unexpected android/app/src/main/res/drawable/ic_launcher_foreground_scaled.xml exists');
}

if (failures.length > 0) {
  console.error('ANDROID LAUNCHER ICON LOCK VERIFICATION FAILED:');
  for (const failure of failures) {
    console.error(` - ${failure}`);
  }
  console.error('The Kamweflex Android launcher icon is permanently locked. Do not modify or redesign it.');
  process.exit(1);
}

console.log(`Android launcher icon lock verified (${Object.keys(lock.files || {}).length} locked files intact).`);
