import { isNativeApp } from './platform.ts';

export async function hapticTap(enabled = true): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeApp()) {
      const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
      await Haptics.impact({ style: ImpactStyle.Light });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(8);
    }
  } catch {
    // Graceful silent fallback
  }
}

export async function hapticMedium(enabled = true): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeApp()) {
      const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
      await Haptics.impact({ style: ImpactStyle.Medium });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(14);
    }
  } catch {
    // Graceful silent fallback
  }
}

export async function hapticSuccess(enabled = true): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeApp()) {
      const { Haptics, NotificationType } = await import('@capacitor/haptics');
      await Haptics.notification({ type: NotificationType.Success });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([10, 28, 12]);
    }
  } catch {
    // Graceful silent fallback
  }
}

export async function hapticWarning(enabled = true): Promise<void> {
  if (!enabled) return;
  try {
    if (isNativeApp()) {
      const { Haptics, NotificationType } = await import('@capacitor/haptics');
      await Haptics.notification({ type: NotificationType.Warning });
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([18, 30, 18]);
    }
  } catch {
    // Graceful silent fallback
  }
}
