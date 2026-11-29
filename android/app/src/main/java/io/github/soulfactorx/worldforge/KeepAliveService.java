package io.github.soulfactorx.worldforge;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/**
 * AI 작업 동안 떠 있는 포그라운드 서비스 — 알림을 띄워 두면 안드로이드가 앱을 멈추거나 연결을 끊지 않는다.
 * CPU·와이파이 잠금도 함께 잡고, 작업이 끝나면 모두 놓는다.
 */
public class KeepAliveService extends Service {

    static final String CHANNEL_WORK = "ai-work";
    static final String CHANNEL_DONE = "ai-done";
    static final int ID_WORK = 1001;
    static final int ID_DONE = 1002;
    static final String EXTRA_TEXT = "text";

    private PowerManager.WakeLock cpu;
    private WifiManager.WifiLock wifi;

    static void ensureChannels(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL_WORK) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_WORK, "AI 작업 진행", NotificationManager.IMPORTANCE_LOW);
            ch.setDescription("앱이 뒤에 있어도 AI 작업을 이어 가는 동안 보입니다");
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        if (nm.getNotificationChannel(CHANNEL_DONE) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL_DONE, "AI 작업 끝남", NotificationManager.IMPORTANCE_DEFAULT);
            ch.setDescription("앱이 뒤에 있을 때 AI 작업이 끝나면 알려 줍니다");
            nm.createNotificationChannel(ch);
        }
    }

    static PendingIntent openApp(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static Notification workNotification(Context c, String text) {
        return new NotificationCompat.Builder(c, CHANNEL_WORK)
            .setSmallIcon(R.drawable.ic_stat_work)
            .setContentTitle("WORLDFORGE — AI 작업 중")
            .setContentText(text)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setContentIntent(openApp(c))
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        ensureChannels(this);
        String text = intent != null && intent.getStringExtra(EXTRA_TEXT) != null ? intent.getStringExtra(EXTRA_TEXT) : "앱을 닫지 않으면 뒤에서도 계속합니다";
        Notification n = workNotification(this, text);
        int type = Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0;
        ServiceCompat.startForeground(this, ID_WORK, n, type);
        if (cpu == null) {
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            cpu = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "worldforge:ai");
            cpu.setReferenceCounted(false);
            // 안전장치: 아무리 길어도 3시간 뒤에는 놓는다
            cpu.acquire(3 * 60 * 60 * 1000L);
        }
        if (wifi == null) {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                wifi = wm.createWifiLock(Build.VERSION.SDK_INT >= 29 ? WifiManager.WIFI_MODE_FULL_HIGH_PERF : WifiManager.WIFI_MODE_FULL, "worldforge:ai");
                wifi.setReferenceCounted(false);
                wifi.acquire();
            }
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onTimeout(int startId, int fgsType) {
        // 안드로이드 15: 데이터 동기화 서비스는 하루 6시간까지 — 넘으면 스스로 멈춘다
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (cpu != null && cpu.isHeld()) cpu.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
        cpu = null; wifi = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
