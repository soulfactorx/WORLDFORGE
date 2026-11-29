package io.github.soulfactorx.worldforge;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/** 웹 쪽에서 AI 작업 시작·끝을 알려 포그라운드 서비스를 켜고 끈다 */
@CapacitorPlugin(name = "KeepAlive", permissions = { @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS }) })
public class KeepAlivePlugin extends Plugin {

    private static volatile boolean foreground = true;
    private boolean running = false;
    private boolean askedPermission = false;

    static void setForeground(boolean on) { foreground = on; }

    /** 웹 쪽이 보낸 알림 내용을 서비스에 넘길 Intent로 */
    private Intent content(PluginCall call) {
        Double pct = call.getDouble("pct");
        Double start = call.getDouble("start");
        return new Intent(getContext(), KeepAliveService.class)
            .putExtra(KeepAliveService.EXTRA_TITLE, call.getString("title", "AI 작업 중"))
            .putExtra(KeepAliveService.EXTRA_TEXT, call.getString("text", "앱을 닫지 않으면 뒤에서도 계속합니다"))
            .putExtra(KeepAliveService.EXTRA_PCT, pct == null ? -1 : (int) Math.round(pct))
            .putExtra(KeepAliveService.EXTRA_START, start == null ? 0L : (long) (double) start);
    }

    @PluginMethod
    public void start(PluginCall call) {
        // 안드로이드 13+: 알림 권한이 없으면 처음 한 번만 묻는다 (거절해도 작업은 이어진다 — 알림만 안 보인다)
        if (Build.VERSION.SDK_INT >= 33 && !askedPermission && getPermissionState("notifications") != PermissionState.GRANTED) {
            askedPermission = true;
            requestPermissionForAlias("notifications", call, "afterPermission");
            return;
        }
        startService(call);
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        startService(call);
    }

    private void startService(PluginCall call) {
        Context c = getContext();
        KeepAliveService.ensureChannels(c);
        NotificationManagerCompat.from(c).cancel(KeepAliveService.ID_DONE);
        Intent i = content(call);
        try {
            ContextCompat.startForegroundService(c, i);
            running = true;
            KeepAliveWebView.setKeepVisible(true);
            call.resolve(result(true));
        } catch (Exception e) {
            // 안드로이드 12+: 앱이 이미 뒤에 있으면 서비스를 새로 띄울 수 없다
            call.resolve(result(false));
        }
    }

    @PluginMethod
    public void update(PluginCall call) {
        if (!running) { call.resolve(result(false)); return; }
        Context c = getContext();
        try {
            NotificationManagerCompat.from(c).notify(KeepAliveService.ID_WORK, KeepAliveService.workNotification(c, content(call)));
        } catch (SecurityException e) { /* 알림 권한 없음 */ }
        call.resolve(result(true));
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Context c = getContext();
        boolean wasRunning = running;
        running = false;
        KeepAliveWebView.setKeepVisible(false);
        c.stopService(new Intent(c, KeepAliveService.class));
        String done = call.getString("doneText");
        // 앱이 뒤에 있을 때 끝났으면 알려 준다
        if (wasRunning && done != null && !foreground) {
            try {
                NotificationManagerCompat.from(c).notify(KeepAliveService.ID_DONE, new NotificationCompat.Builder(c, KeepAliveService.CHANNEL_DONE)
                    .setSmallIcon(R.drawable.ic_stat_work)
                    .setContentTitle("WORLDFORGE")
                    .setContentText(done)
                    .setAutoCancel(true)
                    .setContentIntent(KeepAliveService.openApp(c))
                    .build());
            } catch (SecurityException e) { /* 알림 권한 없음 */ }
        }
        call.resolve(result(false));
    }

    @PluginMethod
    public void isForeground(PluginCall call) {
        JSObject r = new JSObject();
        r.put("foreground", foreground);
        call.resolve(r);
    }

    private JSObject result(boolean on) {
        JSObject r = new JSObject();
        r.put("running", on);
        return r;
    }
}
