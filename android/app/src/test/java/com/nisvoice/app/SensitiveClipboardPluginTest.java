package com.nisvoice.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.PersistableBundle;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.reflect.Method;
import org.junit.Test;
import org.mockito.ArgumentCaptor;

public class SensitiveClipboardPluginTest {

    private static SensitiveClipboardPlugin createTestablePlugin(ClipData clipToReturn) {
        return new SensitiveClipboardPlugin() {
            @Override
            ClipData createPlainTextClip(String label, String text) {
                return clipToReturn;
            }
        };
    }

    @Test
    public void exposesExpectedCapacitorPluginAndMethodAnnotations() throws Exception {
        CapacitorPlugin annotation =
            SensitiveClipboardPlugin.class.getAnnotation(CapacitorPlugin.class);
        assertNotNull(annotation);
        assertEquals("SensitiveClipboard", annotation.name());

        Method copyMethod = SensitiveClipboardPlugin.class.getDeclaredMethod("copy", PluginCall.class);
        assertNotNull(copyMethod.getAnnotation(PluginMethod.class));
    }

    @Test
    public void clampClearAfterSecondsEnforcesZeroToFiveMinuteBounds() {
        assertEquals(0, SensitiveClipboardPlugin.clampClearAfterSeconds(-30));
        assertEquals(0, SensitiveClipboardPlugin.clampClearAfterSeconds(0));
        assertEquals(45, SensitiveClipboardPlugin.clampClearAfterSeconds(45));
        assertEquals(300, SensitiveClipboardPlugin.clampClearAfterSeconds(300));
        assertEquals(300, SensitiveClipboardPlugin.clampClearAfterSeconds(9999));
    }

    @Test
    public void sdkLevelHelpersMatchAndroidApiBoundaries() {
        assertFalse(SensitiveClipboardPlugin.supportsSensitiveFlag(Build.VERSION_CODES.M));
        assertTrue(SensitiveClipboardPlugin.supportsSensitiveFlag(Build.VERSION_CODES.N));
        assertEquals(
            SensitiveClipboardPlugin.EXTRA_IS_SENSITIVE_COMPAT,
            SensitiveClipboardPlugin.resolveSensitiveExtraKey(Build.VERSION_CODES.N)
        );

        assertFalse(SensitiveClipboardPlugin.supportsClearPrimaryClip(Build.VERSION_CODES.O_MR1));
        assertTrue(SensitiveClipboardPlugin.supportsClearPrimaryClip(Build.VERSION_CODES.P));
    }

    @Test
    public void shouldClearPendingClipOnlyMatchesUnmodifiedSecretSnapshot() {
        assertTrue(SensitiveClipboardPlugin.shouldClearPendingClip("nis-secret", "nis-secret"));
        assertFalse(SensitiveClipboardPlugin.shouldClearPendingClip("replaced-text", "nis-secret"));
        assertFalse(SensitiveClipboardPlugin.shouldClearPendingClip(null, "nis-secret"));
        assertFalse(SensitiveClipboardPlugin.shouldClearPendingClip("nis-secret", null));
    }

    @Test
    public void copyInternalRejectsMissingTextAndUnavailableClipboardService() {
        SensitiveClipboardPlugin plugin = createTestablePlugin(mock(ClipData.class));
        PluginCall missingTextCall = mock(PluginCall.class);
        when(missingTextCall.getString("text", null)).thenReturn(null);

        assertNull(
            plugin.copyInternal(
                missingTextCall,
                mock(Context.class),
                mock(Handler.class),
                Build.VERSION_CODES.TIRAMISU
            )
        );
        verify(missingTextCall).reject("Missing clipboard text.");

        PluginCall noServiceCall = mock(PluginCall.class);
        Context ctxWithoutClipboard = mock(Context.class);
        when(noServiceCall.getString("text", null)).thenReturn("secret");
        when(noServiceCall.getInt("clearAfterSeconds", 0)).thenReturn(30);
        when(ctxWithoutClipboard.getSystemService(Context.CLIPBOARD_SERVICE)).thenReturn(null);

        assertNull(
            plugin.copyInternal(
                noServiceCall,
                ctxWithoutClipboard,
                mock(Handler.class),
                Build.VERSION_CODES.TIRAMISU
            )
        );
        verify(noServiceCall).reject("Clipboard service unavailable.");
    }

    @Test
    public void copyInternalMarksSensitiveClipClampsDurationAndExecutesAutoClearSafely() {
        ClipData mockClip = mock(ClipData.class);
        ClipDescription mockDesc = mock(ClipDescription.class);
        when(mockClip.getDescription()).thenReturn(mockDesc);

        SensitiveClipboardPlugin plugin = createTestablePlugin(mockClip);
        PluginCall call = mock(PluginCall.class);
        Context ctx = mock(Context.class);
        ClipboardManager clipboard = mock(ClipboardManager.class);
        Handler handler = mock(Handler.class);

        when(call.getString("text", null)).thenReturn("vault-passphrase");
        when(call.getInt("clearAfterSeconds", 0)).thenReturn(999);
        when(ctx.getSystemService(Context.CLIPBOARD_SERVICE)).thenReturn(clipboard);

        SensitiveClipboardPlugin.CopyResult outcome = plugin.copyInternal(
            call,
            ctx,
            handler,
            Build.VERSION_CODES.TIRAMISU
        );

        assertNotNull(outcome);
        assertTrue(outcome.copied);
        assertTrue(outcome.sensitiveMasked);
        assertEquals(300, outcome.clearAfterSeconds);

        verify(mockDesc).setExtras(any(PersistableBundle.class));
        verify(clipboard).setPrimaryClip(mockClip);
        verify(call).resolve(any(JSObject.class));

        ArgumentCaptor<Runnable> clearCaptor = ArgumentCaptor.forClass(Runnable.class);
        verify(handler).postDelayed(clearCaptor.capture(), eq(300_000L));

        // When clipboard still contains our copied secret, runnable clears it via API 28+ clearPrimaryClip()
        ClipData currentSame = mock(ClipData.class);
        ClipData.Item sameItem = mock(ClipData.Item.class);
        when(currentSame.getItemCount()).thenReturn(1);
        when(currentSame.getItemAt(0)).thenReturn(sameItem);
        when(sameItem.getText()).thenReturn("vault-passphrase");
        when(clipboard.getPrimaryClip()).thenReturn(currentSame);

        clearCaptor.getValue().run();
        verify(clipboard).clearPrimaryClip();

        // When user already overwrote clipboard with something else, do not clear it again
        when(sameItem.getText()).thenReturn("user-overwrote-value");
        clearCaptor.getValue().run();
        verify(clipboard).clearPrimaryClip(); // still only 1 call
    }

    @Test
    public void copyInternalReplacesPriorTimerAndSkipsSensitiveExtrasBelowApiN() {
        ClipData mockClip = mock(ClipData.class);
        ClipDescription mockDesc = mock(ClipDescription.class);
        when(mockClip.getDescription()).thenReturn(mockDesc);

        SensitiveClipboardPlugin plugin = createTestablePlugin(mockClip);
        Context ctx = mock(Context.class);
        ClipboardManager clipboard = mock(ClipboardManager.class);
        Handler handler = mock(Handler.class);
        when(ctx.getSystemService(Context.CLIPBOARD_SERVICE)).thenReturn(clipboard);

        PluginCall firstCall = mock(PluginCall.class);
        when(firstCall.getString("text", null)).thenReturn("first-secret");
        when(firstCall.getInt("clearAfterSeconds", 0)).thenReturn(30);
        plugin.copyInternal(firstCall, ctx, handler, Build.VERSION_CODES.M);

        verify(mockDesc, never()).setExtras(any(PersistableBundle.class));
        ArgumentCaptor<Runnable> runnableCaptor = ArgumentCaptor.forClass(Runnable.class);
        verify(handler).postDelayed(runnableCaptor.capture(), eq(30_000L));

        PluginCall secondCall = mock(PluginCall.class);
        when(secondCall.getString("text", null)).thenReturn("second-secret");
        when(secondCall.getInt("clearAfterSeconds", 0)).thenReturn(-5);
        SensitiveClipboardPlugin.CopyResult secondOutcome = plugin.copyInternal(
            secondCall,
            ctx,
            handler,
            Build.VERSION_CODES.M
        );

        verify(handler).removeCallbacks(runnableCaptor.getValue());
        verify(handler, never()).postDelayed(any(Runnable.class), eq(0L));
        verify(secondCall).resolve(any(JSObject.class));

        assertNotNull(secondOutcome);
        assertFalse(secondOutcome.sensitiveMasked);
        assertEquals(0, secondOutcome.clearAfterSeconds);
    }
}
