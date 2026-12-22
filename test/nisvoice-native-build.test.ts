import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

test('NV-NAT01: Capacitor config targets NisVoice (com.nisvoice.app) and offline bundled out/', () => {
  const capConfig = fs.readFileSync(path.join(root, 'capacitor.config.ts'), 'utf8');
  assert.match(capConfig, /appName:\s*'NisVoice'/);
  assert.match(capConfig, /'com\.nisvoice\.app'/);
  assert.match(capConfig, /webDir:\s*'out'/);
  assert.match(capConfig, /PrivacyScreen:/);
});

test('NV-NAT02: AndroidManifest, Gradle, strings, and ProGuard are hardened for NisVoice', () => {
  const manifest = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'AndroidManifest.xml'),
    'utf8'
  );
  assert.match(manifest, /android:allowBackup="false"/);
  assert.match(manifest, /android:dataExtractionRules="@xml\/data_extraction_rules"/);
  assert.match(manifest, /android:usesCleartextTraffic="false"/);
  assert.match(manifest, /android:networkSecurityConfig="@xml\/network_security_config"/);
  assert.match(manifest, /android\.permission\.RECORD_AUDIO/);
  assert.match(manifest, /android\.permission\.POST_NOTIFICATIONS/);
  assert.match(manifest, /android\.permission\.USE_BIOMETRIC/);
  assert.match(manifest, /android\.speech\.RecognitionService/);
  assert.match(manifest, /android:scheme="nisvoice"\s+android:host="auth-callback"/);
  assert.doesNotMatch(manifest, /REQUEST_IGNORE_BATTERY_OPTIMIZATIONS/);

  const filePathsXml = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'res', 'xml', 'file_paths.xml'),
    'utf8'
  );
  assert.match(filePathsXml, /path="exports\/"/);
  assert.doesNotMatch(filePathsXml, /external-path/);
  assert.doesNotMatch(filePathsXml, /files-path/);

  const gradle = fs.readFileSync(path.join(root, 'android', 'app', 'build.gradle'), 'utf8');
  assert.match(gradle, /namespace\s*=\s*"com\.nisvoice\.app"/);
  assert.match(gradle, /applicationId\s+"com\.nisvoice\.app"/);
  assert.match(gradle, /minifyEnabled\s+true/);
  assert.match(gradle, /shrinkResources\s+true/);

  const stringsXml = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'res', 'values', 'strings.xml'),
    'utf8'
  );
  assert.match(stringsXml, /<string name="app_name">NisVoice<\/string>/);
  assert.match(stringsXml, /<string name="package_name">com\.nisvoice\.app<\/string>/);

  const mainActivity = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'nisvoice', 'app', 'MainActivity.java'),
    'utf8'
  );
  assert.match(mainActivity, /^package com\.nisvoice\.app;/);
  assert.match(mainActivity, /setGeolocationEnabled\(false\)/);
  assert.match(mainActivity, /setAllowUniversalAccessFromFileURLs\(false\)/);
  assert.match(mainActivity, /registerPlugin\(SensitiveClipboardPlugin\.class\)/);
  assert.match(mainActivity, /registerPlugin\(BatterySettingsPlugin\.class\)/);

  const batterySettings = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'nisvoice', 'app', 'BatterySettingsPlugin.java'),
    'utf8'
  );
  assert.match(batterySettings, /ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS/);
  assert.match(batterySettings, /ACTION_APPLICATION_DETAILS_SETTINGS/);

  const sensitiveClipboard = fs.readFileSync(
    path.join(root, 'android', 'app', 'src', 'main', 'java', 'com', 'nisvoice', 'app', 'SensitiveClipboardPlugin.java'),
    'utf8'
  );
  assert.match(sensitiveClipboard, /EXTRA_IS_SENSITIVE/);
  assert.match(sensitiveClipboard, /clearPrimaryClip/);
  assert.match(gradle, /allowUnsignedRelease/);
});

test('NV-NAT03: iOS Info.plist, Entitlements, and Xcode project match NisVoice (com.nisvoice.app)', () => {
  const infoPlist = fs.readFileSync(path.join(root, 'ios', 'App', 'App', 'Info.plist'), 'utf8');
  assert.match(infoPlist, /<string>NisVoice<\/string>/);
  assert.match(infoPlist, /<string>arm64<\/string>/);
  assert.doesNotMatch(infoPlist, /<string>armv7<\/string>/);
  assert.match(infoPlist, /NSMicrophoneUsageDescription/);
  assert.match(infoPlist, /NSSpeechRecognitionUsageDescription/);
  assert.match(infoPlist, /NSFaceIDUsageDescription/);
  assert.match(infoPlist, /<string>nisvoice<\/string>/);

  const capView = fs.readFileSync(
    path.join(root, 'ios', 'App', 'App', 'CapacitorView.swift'),
    'utf8'
  );
  assert.match(capView, /SensitiveClipboardPlugin/);
  assert.match(capView, /\.localOnly:\s*true/);

  const pbxproj = fs.readFileSync(
    path.join(root, 'ios', 'App', 'App.xcodeproj', 'project.pbxproj'),
    'utf8'
  );
  assert.match(pbxproj, /PRODUCT_BUNDLE_IDENTIFIER = com\.nisvoice\.app;/);
  assert.match(pbxproj, /CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/);

  const iosScript = fs.readFileSync(path.join(root, 'scripts', 'build-ios.sh'), 'utf8');
  assert.match(iosScript, /NisVoice\.xcarchive/);
  assert.match(iosScript, /npx cap sync ios/);

  // AUD-027: iOS SPM plugin dependencies and PrivacyInfo.xcprivacy manifest
  const spm = fs.readFileSync(path.join(root, 'ios', 'App', 'CapApp-SPM', 'Package.swift'), 'utf8');
  for (const pluginName of [
    'CapacitorApp',
    'CapacitorBrowser',
    'CapacitorFilesystem',
    'CapacitorHaptics',
    'CapacitorKeyboard',
    'CapacitorLocalNotifications',
    'CapacitorShare',
    'CapacitorSplashScreen',
    'CapacitorStatusBar',
    'CapacitorCommunityPrivacyScreen',
    'CapacitorCommunitySpeechRecognition',
    'CapgoCapacitorNativeBiometric',
  ]) {
    assert.match(spm, new RegExp(`package:\\s*"${pluginName}"`));
  }

  const privacyManifest = fs.readFileSync(
    path.join(root, 'ios', 'App', 'App', 'PrivacyInfo.xcprivacy'),
    'utf8'
  );
  assert.match(privacyManifest, /NSPrivacyAccessedAPICategoryFileTimestamp/);
  assert.match(privacyManifest, /C617\.1/);
  assert.match(privacyManifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.match(pbxproj, /PrivacyInfo\.xcprivacy in Resources/);
});

test('NV-NAT04: HW-05 production build and deploy scripts enforce --sync-vercel CSP verification', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    scripts?: Record<string, string>;
  };
  assert.match(pkg.scripts?.['build:prod'] ?? '', /harden-static-csp\.mjs.*--sync-vercel/);
  assert.match(pkg.scripts?.['build:prod'] ?? '', /--verify-vercel/);
  assert.match(pkg.scripts?.deploy ?? '', /npm run build:prod/);
});
