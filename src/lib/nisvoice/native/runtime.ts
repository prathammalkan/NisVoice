import type { PluginListenerHandle } from '@capacitor/core';
import { isNativeApp } from './platform.ts';

export async function syncNativeChrome(darkTheme: boolean): Promise<void> {
  if (!isNativeApp()) return;
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar');
    await StatusBar.setStyle({ style: darkTheme ? Style.Dark : Style.Light });
    await StatusBar.setOverlaysWebView({ overlay: true });
  } catch {
    // Platform-specific graceful skip
  }
}

export async function initNativeLifecycle(onBackButton?: () => boolean): Promise<() => void> {
  if (!isNativeApp()) return () => {};

  const handles: PluginListenerHandle[] = [];

  try {
    const { SplashScreen } = await import('@capacitor/splash-screen');
    await SplashScreen.hide();
  } catch {
    // Already hidden
  }

  void import('./security-bridge.ts')
    .then(({ initNativeKeyboard }) => initNativeKeyboard())
    .catch(() => {});

  try {
    const { App } = await import('@capacitor/app');
    const backHandle = await App.addListener('backButton', ({ canGoBack }) => {
      const handledByUi = onBackButton?.() ?? false;
      if (handledByUi) return;
      if (canGoBack && typeof window !== 'undefined') {
        window.history.back();
        return;
      }
      App.minimizeApp().catch(() => {});
    });
    handles.push(backHandle);
  } catch {
    // Graceful skip
  }

  return () => {
    for (const h of handles) {
      h.remove().catch(() => {});
    }
  };
}
