package com.nisvoice.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import android.webkit.WebSettings;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.junit.Test;

public class MainActivityTest {

    @Test
    public void mainActivityExtendsCapacitorBridgeAndRegistersSensitiveClipboard() {
        assertTrue(BridgeActivity.class.isAssignableFrom(MainActivity.class));
        assertEquals("com.nisvoice.app", MainActivity.class.getPackage().getName());
        assertSame(SensitiveClipboardPlugin.class, MainActivity.SENSITIVE_CLIPBOARD_PLUGIN);
        assertSame(BatterySettingsPlugin.class, MainActivity.BATTERY_SETTINGS_PLUGIN);

        CapacitorPlugin pluginMeta =
            MainActivity.SENSITIVE_CLIPBOARD_PLUGIN.getAnnotation(CapacitorPlugin.class);
        assertNotNull(pluginMeta);
        assertEquals("SensitiveClipboard", pluginMeta.name());

        CapacitorPlugin batteryMeta =
            MainActivity.BATTERY_SETTINGS_PLUGIN.getAnnotation(CapacitorPlugin.class);
        assertNotNull(batteryMeta);
        assertEquals("BatterySettings", batteryMeta.name());
    }

    @Test
    @SuppressWarnings("deprecation")
    public void applyHardenedWebSettingsDisablesDangerousCapabilities() {
        WebSettings ws = mock(WebSettings.class);

        MainActivity.applyHardenedWebSettings(ws);

        verify(ws).setGeolocationEnabled(false);
        verify(ws).setAllowFileAccessFromFileURLs(false);
        verify(ws).setAllowUniversalAccessFromFileURLs(false);
        verify(ws).setAllowContentAccess(false);
        verify(ws).setJavaScriptCanOpenWindowsAutomatically(false);
        verifyNoMoreInteractions(ws);
    }

    @Test
    public void applyHardenedWebSettingsSafelyIgnoresNull() {
        MainActivity.applyHardenedWebSettings(null);
    }
}
