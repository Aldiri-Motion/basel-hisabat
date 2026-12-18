package ps.hikaya.basel;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.concurrent.TimeUnit;

/** بيشيّك على السيرفر بالخلفية كل ربع ساعة (حتى لو بيّاع مسكّر) وبيطلّع الإشعارات باسم بيّاع */
public class NotifyWorker extends Worker {
    static final String FEED = "https://znrzvqdoomnlskululxa.supabase.co/functions/v1/push";
    static final String CH = "bayya3";

    public NotifyWorker(@NonNull Context c, @NonNull WorkerParameters p) { super(c, p); }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("bayya3", Context.MODE_PRIVATE); }

    @NonNull
    @Override
    public Result doWork() {
        Context c = getApplicationContext();
        SharedPreferences sp = prefs(c);
        String dev = sp.getString("device", "");
        if (dev.length() < 8) return Result.success();
        long since = sp.getLong("since", 0);
        HttpURLConnection con = null;
        try {
            URL u = new URL(FEED + "?op=feed&device=" + URLEncoder.encode(dev, "UTF-8") + "&since=" + since);
            con = (HttpURLConnection) u.openConnection();
            con.setConnectTimeout(15000);
            con.setReadTimeout(15000);
            if (con.getResponseCode() != 200) return Result.success(); // الجهاز مش مفعّل: منستنّى
            StringBuilder sb = new StringBuilder();
            try (BufferedReader r = new BufferedReader(new InputStreamReader(con.getInputStream(), "UTF-8"))) {
                String l; while ((l = r.readLine()) != null) sb.append(l);
            }
            JSONObject j = new JSONObject(sb.toString());
            JSONArray it = j.optJSONArray("items");
            if (it != null) for (int i = 0; i < it.length(); i++) {
                JSONObject o = it.getJSONObject(i);
                show(c, o.optString("title", "بيّاع"), o.optString("body", ""), 1000 + (int) (o.optLong("id") % 100000));
            }
            sp.edit().putLong("since", j.optLong("last", since)).apply();
            return Result.success();
        } catch (Exception e) {
            return Result.retry();
        } finally {
            if (con != null) con.disconnect();
        }
    }

    static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT < 33 || c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED;
    }

    static void channel(Context c) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, "إشعارات بيّاع", NotificationManager.IMPORTANCE_HIGH);
            ch.setDescription("تحديثات، بضاعة خلصت أو قرّبت تخلص، أصناف جديدة");
            c.getSystemService(NotificationManager.class).createNotificationChannel(ch);
        }
    }

    static void show(Context c, String title, String body, int id) {
        if (!allowed(c)) return;
        channel(c);
        Intent i = new Intent(c, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
        b.setSmallIcon(R.drawable.ic_notify)
            .setColor(0xFF981C24)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new Notification.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pi);
        if (Build.VERSION.SDK_INT < 26) b.setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        c.getSystemService(NotificationManager.class).notify(id, b.build());
    }

    static void schedule(Context c) {
        Constraints k = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        PeriodicWorkRequest r = new PeriodicWorkRequest.Builder(NotifyWorker.class, 15, TimeUnit.MINUTES).setConstraints(k).build();
        WorkManager.getInstance(c).enqueueUniquePeriodicWork("bayya3-feed", ExistingPeriodicWorkPolicy.KEEP, r);
    }

    static void now(Context c) {
        Constraints k = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
        WorkManager.getInstance(c).enqueueUniqueWork("bayya3-now", ExistingWorkPolicy.REPLACE,
            new OneTimeWorkRequest.Builder(NotifyWorker.class).setConstraints(k).build());
    }
}
