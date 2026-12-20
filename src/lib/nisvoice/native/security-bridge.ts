import {
  AccessControl,
  BiometryType,
  type NativeBiometric as NativeBiometricPlugin,
} from '@capgo/capacitor-native-biometric';
import { getPlatform, isNativeApp } from './platform.ts';

const VAULT_BIO_DATA_KEY = 'nisvoice.vault.master';
const LEGACY_WEAK_BIO_KEY = 'nisvoice.vault.master.face';

export type BiometricStorageMode = 'strong' | 'face';

export interface BiometryCapability {
  available: boolean;
  strong: boolean;
  weakOnly: boolean;
  faceSupported: boolean;
  fingerprintSupported: boolean;
  biometryType: 'face' | 'fingerprint' | 'face_and_fingerprint' | 'none';
  label: string;
}

export interface BiometryAvailabilityRaw {
  isAvailable: boolean;
  strongBiometryIsAvailable: boolean;
  biometryType: BiometryType;
}

export interface BiometricStorageDriver {
  platform: string;
  isNative: boolean;
  isAvailable: (opts: {
    useFallback: boolean;
    preferMultipleBiometryType?: boolean;
  }) => Promise<BiometryAvailabilityRaw>;
  verifyIdentity: (opts: Parameters<typeof NativeBiometricPlugin.verifyIdentity>[0]) => Promise<void>;
  setData: (opts: Parameters<typeof NativeBiometricPlugin.setData>[0]) => Promise<void>;
  getSecureData: (opts: Parameters<typeof NativeBiometricPlugin.getSecureData>[0]) => Promise<{ value?: string }>;
  deleteData: (opts: Parameters<typeof NativeBiometricPlugin.deleteData>[0]) => Promise<void>;
}

function getDefaultBiometricDriver(): BiometricStorageDriver {
  return {
    platform: getPlatform(),
    isNative: isNativeApp(),
    isAvailable: async (opts) => {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      return NativeBiometric.isAvailable(opts);
    },
    verifyIdentity: async (opts) => {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      return NativeBiometric.verifyIdentity(opts);
    },
    setData: async (opts) => {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      return NativeBiometric.setData(opts);
    },
    getSecureData: async (opts) => {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      return NativeBiometric.getSecureData(opts);
    },
    deleteData: async (opts) => {
      const { NativeBiometric } = await import('@capgo/capacitor-native-biometric');
      return NativeBiometric.deleteData(opts);
    },
  };
}

/**
 * Classifies native biometric availability. Devices without Class 3 strong
 * hardware biometrics (weakOnly = true) are marked unavailable so they fall back
 * strictly to Device PIN instead of weakening Keystore protections.
 */
export function resolveBiometryCapability(
  isNative: boolean,
  info?: BiometryAvailabilityRaw
): BiometryCapability {
  if (!isNative || !info) {
    return {
      available: false,
      strong: false,
      weakOnly: false,
      faceSupported: false,
      fingerprintSupported: false,
      biometryType: 'none',
      label: 'Biometric',
    };
  }

  const rawType = info.biometryType;
  const faceSupported =
    rawType === BiometryType.FACE_ID ||
    rawType === BiometryType.FACE_AUTHENTICATION ||
    rawType === BiometryType.IRIS_AUTHENTICATION ||
    rawType === BiometryType.MULTIPLE;
  const fingerprintSupported =
    rawType === BiometryType.TOUCH_ID ||
    rawType === BiometryType.FINGERPRINT ||
    rawType === BiometryType.MULTIPLE;

  let biometryType: BiometryCapability['biometryType'] = 'none';
  let label = 'Biometric Unlock';
  if (rawType === BiometryType.FACE_ID) {
    biometryType = 'face';
    label = 'Face ID';
  } else if (rawType === BiometryType.MULTIPLE) {
    biometryType = 'face_and_fingerprint';
    label = 'Face & Fingerprint';
  } else if (
    rawType === BiometryType.FACE_AUTHENTICATION ||
    rawType === BiometryType.IRIS_AUTHENTICATION
  ) {
    biometryType = 'face';
    label = 'Face Recognition';
  } else if (
    rawType === BiometryType.FINGERPRINT ||
    rawType === BiometryType.TOUCH_ID
  ) {
    biometryType = 'fingerprint';
    label = rawType === BiometryType.TOUCH_ID ? 'Touch ID' : 'Fingerprint';
  }

  const hasStrong = Boolean(info.isAvailable && info.strongBiometryIsAvailable);
  const weakOnly = Boolean(info.isAvailable && !info.strongBiometryIsAvailable);

  return {
    available: hasStrong,
    strong: hasStrong,
    weakOnly,
    faceSupported,
    fingerprintSupported,
    biometryType,
    label,
  };
}

export async function syncPrivacyScreen(enabled: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { PrivacyScreen } = await import('@capacitor-community/privacy-screen');
    if (enabled) {
      await PrivacyScreen.enable();
    } else {
      await PrivacyScreen.disable();
    }
  } catch {
    // Graceful no-op on unsupported platform
  }
}

export async function initNativeKeyboard(): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { Keyboard, KeyboardResize } = await import('@capacitor/keyboard');
    await Keyboard.setResizeMode({ mode: KeyboardResize.Body });
  } catch {
    // Platform does not support setResizeMode
  }
}

export async function checkBiometricAvailable(
  driver: BiometricStorageDriver = getDefaultBiometricDriver()
): Promise<BiometryCapability> {
  if (!driver.isNative) {
    return resolveBiometryCapability(false);
  }
  try {
    const info = await driver.isAvailable({
      useFallback: false,
      preferMultipleBiometryType: true,
    });
    return resolveBiometryCapability(true, info);
  } catch {
    return resolveBiometryCapability(false);
  }
}

export async function verifyBiometricIdentity(
  reason = 'Unlock NisVoice Vault & Private Captures',
  driver: BiometricStorageDriver = getDefaultBiometricDriver()
): Promise<boolean> {
  if (!driver.isNative) return false;
  try {
    await driver.verifyIdentity({
      reason,
      title: 'Biometric Verification',
      subtitle: 'Verify strong biometrics to continue',
      negativeButtonText: 'Use PIN',
      useFallback: false,
      maxAttempts: 3,
      allowedBiometryTypes: [
        BiometryType.FACE_ID,
        BiometryType.TOUCH_ID,
        BiometryType.FINGERPRINT,
        BiometryType.MULTIPLE,
      ],
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Enrolls Vault key into device Keystore / Secure Enclave using per-operation
 * biometric ACLs (`AccessControl.BIOMETRY_ANY` + `authValidityDuration: 0`).
 * Android Class 2 (weak) biometry without Keystore support is rejected so the
 * app falls back strictly to Device PIN.
 */
export async function storeBiometricVaultKey(
  vaultKey: string,
  driver: BiometricStorageDriver = getDefaultBiometricDriver()
): Promise<{ ok: boolean; method: 'strong' | null }> {
  if (!driver.isNative || !vaultKey) return { ok: false, method: null };

  const cap = await checkBiometricAvailable(driver);
  if (!cap.available || !cap.strong) {
    return { ok: false, method: null };
  }

  const isIos = driver.platform === 'ios';
  if (isIos) {
    const verified = await verifyBiometricIdentity(
      `Verify ${cap.label} to enable Vault unlock`,
      driver
    );
    if (!verified) return { ok: false, method: null };
  }

  try {
    await driver.setData({
      key: VAULT_BIO_DATA_KEY,
      value: vaultKey,
      accessControl: AccessControl.BIOMETRY_ANY,
      authValidityDuration: 0,
      title: `Protect Vault with ${cap.label}`,
      negativeButtonText: 'Cancel',
      maxAttempts: 3,
    });
    await driver.deleteData({ key: LEGACY_WEAK_BIO_KEY }).catch(() => {});
    return { ok: true, method: 'strong' };
  } catch {
    return { ok: false, method: null };
  }
}

export async function unlockBiometricVaultKey(
  reason = 'Unlock NisVoice Vault',
  method: BiometricStorageMode = 'strong',
  driver: BiometricStorageDriver = getDefaultBiometricDriver()
): Promise<string | null> {
  if (!driver.isNative) return null;

  // Reject legacy weak 'face' enrollments and clean up old unauthenticated slot
  if (method === 'face') {
    await driver.deleteData({ key: LEGACY_WEAK_BIO_KEY }).catch(() => {});
    return null;
  }

  const cap = await checkBiometricAvailable(driver);
  if (!cap.available || !cap.strong) {
    return null;
  }

  try {
    const res = await driver.getSecureData({
      key: VAULT_BIO_DATA_KEY,
      reason,
      title: 'Unlock NisVoice',
      subtitle: 'Decrypt private Vault via hardware Keystore',
      negativeButtonText: 'Use PIN',
      maxAttempts: 3,
    });
    return typeof res?.value === 'string' && res.value.length > 0 ? res.value : null;
  } catch {
    return null;
  }
}

export async function clearBiometricVaultKey(
  driver: BiometricStorageDriver = getDefaultBiometricDriver()
): Promise<void> {
  if (!driver.isNative) return;
  await driver.deleteData({ key: VAULT_BIO_DATA_KEY }).catch(() => {});
  await driver.deleteData({ key: LEGACY_WEAK_BIO_KEY }).catch(() => {});
}
