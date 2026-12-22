package com.nisvoice.app;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.reflect.Method;
import java.util.ArrayList;
import java.util.List;
import org.junit.Test;

public class BatterySettingsPluginTest {

    @Test
    public void exposesExpectedCapacitorPluginAndMethodAnnotations() throws Exception {
        CapacitorPlugin annotation =
            BatterySettingsPlugin.class.getAnnotation(CapacitorPlugin.class);
        assertNotNull(annotation);
        assertEquals("BatterySettings", annotation.name());

        Method method =
            BatterySettingsPlugin.class.getDeclaredMethod("openBatterySettings", PluginCall.class);
        assertNotNull(method.getAnnotation(PluginMethod.class));
    }

    @Test
    public void candidateActionsPreferBatteryOptimizationThenAppDetailsFallback() {
        assertArrayEquals(
            new String[] {
                BatterySettingsPlugin.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
                BatterySettingsPlugin.ACTION_APPLICATION_DETAILS_SETTINGS,
                BatterySettingsPlugin.ACTION_SETTINGS,
            },
            BatterySettingsPlugin.candidateActions()
        );
    }

    @Test
    public void fallsBackToAppDetailsWhenBatteryOptimizationScreenUnavailableOrThrows() {
        List<String> launchedActions = new ArrayList<>();
        BatterySettingsPlugin plugin = new BatterySettingsPlugin() {
            @Override
            Intent buildIntent(String action, String packageName) {
                Intent mockIntent = mock(Intent.class);
                when(mockIntent.getAction()).thenReturn(action);
                return mockIntent;
            }

            @Override
            boolean canResolveIntent(Context ctx, Intent intent) {
                return true;
            }

            @Override
            void launchIntent(Context ctx, Activity activity, Intent intent) {
                String action = intent.getAction();
                if (BatterySettingsPlugin.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS.equals(action)) {
                    throw new ActivityNotFoundException("Not supported on OEM");
                }
                launchedActions.add(action);
            }
        };

        PluginCall call = mock(PluginCall.class);
        Context ctx = mock(Context.class);
        when(ctx.getPackageName()).thenReturn("com.nisvoice.app");

        BatterySettingsPlugin.OpenResult outcome =
            plugin.openBatterySettingsInternal(call, ctx, mock(Activity.class));
        assertTrue(outcome.opened);
        assertEquals(BatterySettingsPlugin.ACTION_APPLICATION_DETAILS_SETTINGS, outcome.action);
        assertEquals(List.of(BatterySettingsPlugin.ACTION_APPLICATION_DETAILS_SETTINGS), launchedActions);
        verify(call).resolve(any(JSObject.class));
    }

    @Test
    public void returnsOpenedFalseSafelyWhenContextMissing() {
        BatterySettingsPlugin plugin = new BatterySettingsPlugin();
        PluginCall call = mock(PluginCall.class);

        BatterySettingsPlugin.OpenResult outcome =
            plugin.openBatterySettingsInternal(call, null, null);
        assertFalse(outcome.opened);
        assertNull(outcome.action);
        verify(call).resolve(any(JSObject.class));
    }
}
