package com.nisvoice.app;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "BatterySettings")
public class BatterySettingsPlugin extends Plugin {

    static final String ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS =
        Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS;
    static final String ACTION_APPLICATION_DETAILS_SETTINGS =
        Settings.ACTION_APPLICATION_DETAILS_SETTINGS;
    static final String ACTION_SETTINGS = Settings.ACTION_SETTINGS;

    Intent buildIntent(String action, String packageName) {
        Intent intent;
        if (ACTION_APPLICATION_DETAILS_SETTINGS.equals(action) && packageName != null && !packageName.isEmpty()) {
            intent = new Intent(action, Uri.fromParts("package", packageName, null));
        } else {
            intent = new Intent(action);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return intent;
    }

    boolean canResolveIntent(Context ctx, Intent intent) {
        if (ctx == null || intent == null) return false;
        PackageManager pm = ctx.getPackageManager();
        return pm != null && intent.resolveActivity(pm) != null;
    }

    void launchIntent(Context ctx, Activity activity, Intent intent) {
        if (activity != null) {
            activity.startActivity(intent);
        } else {
            ctx.startActivity(intent);
        }
    }

    static String[] candidateActions() {
        return new String[] {
            ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS,
            ACTION_APPLICATION_DETAILS_SETTINGS,
            ACTION_SETTINGS,
        };
    }

    static final class OpenResult {
        final boolean opened;
        final String action;

        OpenResult(boolean opened, String action) {
            this.opened = opened;
            this.action = action;
        }

        JSObject toJSObject() {
            JSObject res = new JSObject();
            res.put("opened", opened);
            if (action != null) {
                res.put("action", action);
            }
            return res;
        }
    }

    @PluginMethod
    public void openBatterySettings(PluginCall call) {
        openBatterySettingsInternal(call, getContext(), getActivity());
    }

    OpenResult openBatterySettingsInternal(PluginCall call, Context ctx, Activity activity) {
        if (ctx == null) {
            OpenResult out = new OpenResult(false, null);
            call.resolve(out.toJSObject());
            return out;
        }

        String packageName = ctx.getPackageName();
        for (String action : candidateActions()) {
            Intent intent = buildIntent(action, packageName);
            if (!canResolveIntent(ctx, intent)) {
                continue;
            }
            try {
                launchIntent(ctx, activity, intent);
                OpenResult out = new OpenResult(true, action);
                call.resolve(out.toJSObject());
                return out;
            } catch (ActivityNotFoundException | SecurityException ignored) {
                // Fall through to the next OEM-compatible settings screen
            }
        }

        OpenResult out = new OpenResult(false, null);
        call.resolve(out.toJSObject());
        return out;
    }
}
