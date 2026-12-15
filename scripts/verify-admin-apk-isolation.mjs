import fs from 'fs';
import path from 'path';

const root = process.cwd();

function readUtf8(relPath) {
  const full = path.join(root, relPath);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required file: ${relPath}`);
  }
  return fs.readFileSync(full, 'utf8');
}

const adminGradle = readUtf8('android-admin/app/build.gradle.kts');
if (!adminGradle.includes('applicationId = "com.kamweflex.admin"')) {
  throw new Error('Admin APK applicationId must remain "com.kamweflex.admin".');
}
if (!adminGradle.includes('namespace = "com.kamweflex.admin"')) {
  throw new Error('Admin APK namespace must remain "com.kamweflex.admin".');
}
if (adminGradle.includes('com.kamweflex.app')) {
  throw new Error('Admin APK build config must stay isolated from com.kamweflex.app.');
}

const stringsXml = readUtf8('android-admin/app/src/main/res/values/strings.xml');
if (!stringsXml.includes('>Kamweflex Admin<')) {
  throw new Error('Admin APK app_name must remain "Kamweflex Admin".');
}

const mainActivity = readUtf8('android-admin/app/src/main/java/com/kamweflex/admin/MainActivity.kt');
if (!mainActivity.includes('/admin-panel.html') || !mainActivity.includes('AdminUrlGuard')) {
  throw new Error('Admin APK MainActivity must strictly lock navigation to /admin-panel.html via AdminUrlGuard.');
}

const adminOnlyShell = readUtf8('src/components/AdminOnlyShell.tsx');
for (const forbidden of ['HomeView', 'NavbarAndStyles', 'MobileBottomNav', 'Footer', 'AdvancedMusicPlayer']) {
  if (adminOnlyShell.includes(forbidden)) {
    throw new Error(`AdminOnlyShell must NOT import or render consumer website component "${forbidden}".`);
  }
}
if (!adminOnlyShell.includes('AdminDashboard')) {
  throw new Error('AdminOnlyShell must render the exact AdminDashboard component.');
}

const workflow = readUtf8('.github/workflows/build-admin-android-apk.yml');
if (!workflow.includes('make_latest: false')) {
  throw new Error('Admin APK workflow must set make_latest: false so consumer APK OTA updates are never hijacked.');
}
if (!workflow.includes('Kamweflex-Admin.apk')) {
  throw new Error('Admin APK workflow must output Kamweflex-Admin.apk.');
}
if (
  workflow.includes('public/kamweflex.apk') ||
  workflow.includes('public/apk-info.json') ||
  workflow.includes('Kamweflex-Android.apk')
) {
  throw new Error('Admin APK workflow must NEVER modify public/kamweflex.apk, public/apk-info.json, or Kamweflex-Android.apk.');
}

console.log('OK: Kamweflex Admin APK strictly hosts exact AdminDashboard only and stays isolated from consumer app locks.');
