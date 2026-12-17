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
    private static final String HOME = "https://aldiri-motion.github.io/basel-hisabat/";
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

        if (!hasCamera()) askCamera();
        bindPrinter();
        web.loadUrl(HOME);
    }

    private boolean hasCamera() {
        return Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
    }

    private void askCamera() {
        if (Build.VERSION.SDK_INT >= 23) requestPermissions(new String[]{Manifest.permission.CAMERA}, 7);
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
