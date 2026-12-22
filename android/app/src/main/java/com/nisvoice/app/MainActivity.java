package com.nisvoice.app;

import android.os.Bundle;
import android.webkit.WebSettings;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;

public class MainActivity extends BridgeActivity {

    static final Class<? extends Plugin> SENSITIVE_CLIPBOARD_PLUGIN = SensitiveClipboardPlugin.class;
    static final Class<? extends Plugin> BATTERY_SETTINGS_PLUGIN = BatterySettingsPlugin.class;

    static void applyHardenedWebSettings(WebSettings ws) {
        if (ws == null) {
            return;
        }
        ws.setGeolocationEnabled(false);
        ws.setAllowFileAccessFromFileURLs(false);
        ws.setAllowUniversalAccessFromFileURLs(false);
        ws.setAllowContentAccess(false);
        ws.setJavaScriptCanOpenWindowsAutomatically(false);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SensitiveClipboardPlugin.class);
        registerPlugin(BatterySettingsPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getBridge() != null && getBridge().getWebView() != null) {
            applyHardenedWebSettings(getBridge().getWebView().getSettings());
        }
    }
}
