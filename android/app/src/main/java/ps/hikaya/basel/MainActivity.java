package ps.hikaya.basel;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.sunmi.peripheral.printer.InnerPrinterCallback;
import com.sunmi.peripheral.printer.InnerPrinterManager;
import com.sunmi.peripheral.printer.SunmiPrinterService;

/** تطبيق حسابات باسل: بيفتح النظام، وبيوصله بطابعة جهاز Sunmi المدمجة */
public class MainActivity extends Activity {
    private static final String HOME = "https://aldiri-motion.github.io/bayya3/";
    private static final int FILE_REQ = 41;
    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private volatile SunmiPrinterService printer;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setTextZoom(100);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.addJavascriptInterface(new Bridge(), "SunmiPOS");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest req) {
                Uri u = req.getUrl();
                String host = u.getHost() == null ? "" : u.getHost();
                if (host.endsWith("github.io") || host.endsWith("supabase.co")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    v.loadDataWithBaseURL(HOME, "<html dir='rtl'><body style='font-family:sans-serif;text-align:center;padding:60px 20px;color:#333'>"
                        + "<h2>ما في إنترنت</h2><p>تأكد إن الجهاز متصل بالنت وجرّب كمان مرة.</p>"
                        + "<button style='font-size:18px;padding:12px 28px;border:0;border-radius:12px;background:#981c24;color:#fff' onclick=\"location.href='" + HOME + "'\">جرّب كمان مرة</button>"
                        + "</body></html>", "text/html", "utf-8", null);
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                try { startActivityForResult(params.createIntent(), FILE_REQ); }
                catch (Exception e) { fileCb = null; return false; }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest req) {
                runOnUiThread(() -> {
                    if (hasCamera()) req.grant(req.getResources());
                    else { askCamera(); req.deny(); }
                });
            }
        });

        askPerms();
        bindPrinter();
        web.loadUrl(HOME);
    }

    private boolean hasCamera() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private void askCamera() {
        if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[]{Manifest.permission.CAMERA}, 7);
    }

    /** أول ما يفتح: الكاميرا (للباركود) والإشعارات (أندرويد 13 وفوق) بطلب واحد */
    private void askPerms() {
        java.util.ArrayList<String> L = new java.util.ArrayList<>();
        if (!hasCamera()) L.add(Manifest.permission.CAMERA);
        if (!NotifyWorker.allowed(this) && Build.VERSION.SDK_INT >= 33) L.add(Manifest.permission.POST_NOTIFICATIONS);
        if (!L.isEmpty() && Build.VERSION.SDK_INT >= 23) requestPermissions(L.toArray(new String[0]), 7);
    }

    private void bindPrinter() {
        try {
            InnerPrinterManager.getInstance().bindService(this, new InnerPrinterCallback() {
                @Override protected void onConnected(SunmiPrinterService service) { printer = service; }
                @Override protected void onDisconnected() { printer = null; }
            });
        } catch (Exception e) { printer = null; } // الجهاز مش Sunmi: النظام بيشتغل عادي بدون طابعة
    }

    /** الواجهة اللي بيشوفها النظام: window.SunmiPOS */
    private class Bridge {
        @JavascriptInterface
        public boolean isReady() { return printer != null; }

        /** النظام بيعطينا رقم الجهاز (المفعّل) عشان نسحب الإشعارات بالخلفية */
        @JavascriptInterface
        public void setDevice(String id) {
            if (id == null || id.length() < 8) return;
            NotifyWorker.prefs(MainActivity.this).edit().putString("device", id).apply();
            NotifyWorker.schedule(MainActivity.this);
            NotifyWorker.now(MainActivity.this);
        }

        @JavascriptInterface
        public boolean notifyAllowed() { return NotifyWorker.allowed(MainActivity.this); }

        @JavascriptInterface
        public void askNotify() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= 33 && !NotifyWorker.allowed(MainActivity.this)) {
                    if (shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS) || !NotifyWorker.prefs(MainActivity.this).getBoolean("asked", false)) {
                        NotifyWorker.prefs(MainActivity.this).edit().putBoolean("asked", true).apply();
                        requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 8);
                        return;
                    }
                }
                try { // مسكّرها من قبل: منفتحله إعدادات إشعارات بيّاع
                    Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(i);
                } catch (Exception ignored) { }
            });
        }

        @JavascriptInterface
        public boolean testNotify() {
            if (!NotifyWorker.allowed(MainActivity.this)) return false;
            NotifyWorker.show(MainActivity.this, "بيّاع 🔔 إشعار تجربة", "الإشعارات شغّالة ✓ رح توصلك حتى لو بيّاع مسكّر", 7);
            return true;
        }

        /** صورة (فاتورة، كشف حساب…) بتنفتح بقائمة المشاركة: واتساب وغيره */
        @JavascriptInterface
        public boolean shareImage(String base64, String text) {
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                java.io.File dir = new java.io.File(getCacheDir(), "share");
                if (!dir.exists()) dir.mkdirs();
                java.io.File f = new java.io.File(dir, "bayya3-" + System.currentTimeMillis() + ".png");
                try (java.io.FileOutputStream o = new java.io.FileOutputStream(f)) { o.write(data); }
                Uri u = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, "ps.hikaya.basel.files", f);
                Intent i = new Intent(Intent.ACTION_SEND);
                i.setType("image/png");
                i.putExtra(Intent.EXTRA_STREAM, u);
                if (text != null && !text.isEmpty()) i.putExtra(Intent.EXTRA_TEXT, text);
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                runOnUiThread(() -> { try { startActivity(Intent.createChooser(i, "شارك")); } catch (Exception ignored) { } });
                return true;
            } catch (Exception e) { return false; }
        }

        @JavascriptInterface
        public boolean printImage(String base64) {
            SunmiPrinterService p = printer;
            if (p == null) { bindPrinter(); return false; }
            try {
                byte[] data = Base64.decode(base64, Base64.DEFAULT);
                Bitmap bmp = BitmapFactory.decodeByteArray(data, 0, data.length);
                p.printerInit(null);
                p.printBitmap(bmp, null);
                p.lineWrap(4, null);
                return true;
            } catch (Exception e) { return false; }
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == FILE_REQ && fileCb != null) {
            fileCb.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(res, data));
            fileCb = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        try { InnerPrinterManager.getInstance().unBindService(this, null); } catch (Exception ignored) { }
        super.onDestroy();
    }
}
