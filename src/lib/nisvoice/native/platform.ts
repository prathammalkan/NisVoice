export type MobilePlatform = 'android' | 'ios' | 'web';

export function getPlatform(): MobilePlatform {
  try {
    if (typeof window === 'undefined') return 'web';
    const win = window as unknown as {
      CapacitorCustomPlatform?: { name?: string };
      Capacitor?: { getPlatform?: () => string };
      androidBridge?: unknown;
      webkit?: { messageHandlers?: { bridge?: unknown } };
    };
    const p =
      win.CapacitorCustomPlatform?.name ??
      win.Capacitor?.getPlatform?.() ??
      (win.androidBridge
        ? 'android'
        : win.webkit?.messageHandlers?.bridge
          ? 'ios'
          : 'web');
    if (p === 'android' || p === 'ios') return p;
  } catch {
    // Non-browser / Node fallback
  }
  return 'web';
}

export function isNativeApp(): boolean {
  return getPlatform() !== 'web';
}

export function isAndroidApp(): boolean {
  return isNativeApp() && getPlatform() === 'android';
}

export function isIosApp(): boolean {
  return isNativeApp() && getPlatform() === 'ios';
}
