package com.nisvoice.app;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SensitiveClipboard")
public class SensitiveClipboardPlugin extends Plugin {

    static final int MAX_CLEAR_AFTER_SECONDS = 300;
    static final String EXTRA_IS_SENSITIVE_COMPAT = "android.content.extra.IS_SENSITIVE";
    private Handler mainHandler;
    private Runnable pendingClearRunnable = null;

    static final class CopyResult {
        final boolean copied;
        final boolean sensitiveMasked;
        final int clearAfterSeconds;

        CopyResult(boolean copied, boolean sensitiveMasked, int clearAfterSeconds) {
            this.copied = copied;
            this.sensitiveMasked = sensitiveMasked;
            this.clearAfterSeconds = clearAfterSeconds;
        }

        JSObject toJSObject() {
            JSObject ret = new JSObject();
            ret.put("copied", copied);
            ret.put("sensitiveMasked", sensitiveMasked);
            ret.put("clearAfterSeconds", clearAfterSeconds);
            return ret;
        }
    }

    static int clampClearAfterSeconds(int clearAfterSeconds) {
        return Math.max(0, Math.min(MAX_CLEAR_AFTER_SECONDS, clearAfterSeconds));
    }

    static boolean supportsSensitiveFlag(int sdkInt) {
        return sdkInt >= Build.VERSION_CODES.N;
    }

    static String resolveSensitiveExtraKey(int sdkInt) {
        if (sdkInt >= Build.VERSION_CODES.TIRAMISU && ClipDescription.EXTRA_IS_SENSITIVE != null) {
            return ClipDescription.EXTRA_IS_SENSITIVE;
        }
        return EXTRA_IS_SENSITIVE_COMPAT;
    }

    static boolean supportsClearPrimaryClip(int sdkInt) {
        return sdkInt >= Build.VERSION_CODES.P;
    }

    static boolean shouldClearPendingClip(CharSequence currentText, String copiedSnapshot) {
        return currentText != null && copiedSnapshot != null && copiedSnapshot.contentEquals(currentText);
    }

    ClipData createPlainTextClip(String label, String text) {
        return ClipData.newPlainText(label, text);
    }

    private Handler getMainHandler() {
        if (mainHandler == null && Looper.getMainLooper() != null) {
            mainHandler = new Handler(Looper.getMainLooper());
        }
        return mainHandler;
    }

    @PluginMethod
    public void copy(PluginCall call) {
        copyInternal(call, getContext(), getMainHandler(), Build.VERSION.SDK_INT);
    }

    CopyResult copyInternal(PluginCall call, Context ctx, Handler handler, int sdkInt) {
        String text = call.getString("text", null);
        if (text == null) {
            call.reject("Missing clipboard text.");
            return null;
        }

        int clearAfterSeconds = call.getInt("clearAfterSeconds", 0);
        int boundedClearSeconds = clampClearAfterSeconds(clearAfterSeconds);

        if (ctx == null) {
            call.reject("Clipboard context unavailable.");
            return null;
        }
        ClipboardManager clipboard = (ClipboardManager) ctx.getSystemService(Context.CLIPBOARD_SERVICE);
        if (clipboard == null) {
            call.reject("Clipboard service unavailable.");
            return null;
        }

        ClipData clip = createPlainTextClip("NisVoice Secret", text);
        if (supportsSensitiveFlag(sdkInt) && clip != null && clip.getDescription() != null) {
            PersistableBundle extras = new PersistableBundle();
            extras.putBoolean(resolveSensitiveExtraKey(sdkInt), true);
            clip.getDescription().setExtras(extras);
        }

        clipboard.setPrimaryClip(clip);

        if (pendingClearRunnable != null && handler != null) {
            handler.removeCallbacks(pendingClearRunnable);
            pendingClearRunnable = null;
        }

        if (boundedClearSeconds > 0 && handler != null) {
            final String copiedSnapshot = text;
            pendingClearRunnable = () -> {
                try {
                    ClipData current = clipboard.getPrimaryClip();
                    if (current != null && current.getItemCount() > 0) {
                        CharSequence curText = current.getItemAt(0).getText();
                        if (shouldClearPendingClip(curText, copiedSnapshot)) {
                            if (supportsClearPrimaryClip(sdkInt)) {
                                clipboard.clearPrimaryClip();
                            } else {
                                clipboard.setPrimaryClip(createPlainTextClip("", ""));
                            }
                        }
                    }
                } catch (RuntimeException ignored) {
                    // Graceful skip if OS restricts background clipboard access
                }
            };
            handler.postDelayed(pendingClearRunnable, boundedClearSeconds * 1000L);
        }

        CopyResult outcome = new CopyResult(true, supportsSensitiveFlag(sdkInt), boundedClearSeconds);
        call.resolve(outcome.toJSObject());
        return outcome;
    }
}
