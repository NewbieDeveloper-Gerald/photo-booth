package ph.photobooth.screen;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;

import com.google.zxing.integration.android.IntentIntegrator;
import com.google.zxing.integration.android.IntentResult;

/**
 * Boothwright guest screen for Android phones and tablets — connects by scanning the booth's QR code.
 *
 * <p>No USB cable, no ADB, and no IP address typing: open the app, point at the QR code shown in
 * Boothwright (Start screen or Sharing -> Tablet guest screen), and the full-screen booth opens
 * immediately. The last valid booth URL is remembered so reopening reconnects automatically.
 */
public class MainActivity extends Activity {

    private static final String PREFS = "booth_screen_prefs";
    private static final String KEY_BOOTH_URL = "booth_url";
    private static final int BOOTH_PORT = 47626;

    private WebView webView;
    private Button scanOverlayButton;
    private String activeBoothOrigin = null;
    private String lastUrl = null;
    private boolean autoScannedThisLaunch = false;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0c0d10"));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0c0d10"));
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        webView.addJavascriptInterface(new BoothBridge(), "BoothApp");
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String target = request == null || request.getUrl() == null ? null : request.getUrl().toString();
                return !isSameBoothOrigin(target);
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String target) {
                return !isSameBoothOrigin(target);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showConnectPage("Could not reach the photo booth. Check that this device is on the same Wi-Fi, then retry or scan a new QR code.", true);
                }
            }
        });
        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        scanOverlayButton = createScanOverlayButton();
        root.addView(scanOverlayButton);

        setContentView(root);
        hideSystemBars();

        String saved = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_BOOTH_URL, null);
        if (isAllowedBoothUrl(saved)) {
            connectToBooth(saved);
        } else {
            showConnectPage("Point this device at the QR code shown on your Boothwright PC.", false);
            if (!autoScannedThisLaunch) {
                autoScannedThisLaunch = true;
                launchQrScanner();
            }
        }
    }

    private Button createScanOverlayButton() {
        Button button = new Button(this);
        button.setText("Scan QR");
        button.setAllCaps(false);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        button.setTextColor(Color.parseColor("#f4f5f7"));
        button.setAlpha(0.72f);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#cc14161b"));
        bg.setCornerRadius(dp(18));
        bg.setStroke(dp(1), Color.parseColor("#3b4252"));
        button.setBackground(bg);
        button.setPadding(dp(14), dp(6), dp(14), dp(6));

        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.TOP | Gravity.END);
        params.setMargins(0, dp(12), dp(12), 0);
        button.setLayoutParams(params);
        button.setOnClickListener(v -> launchQrScanner());
        return button;
    }

    private void launchQrScanner() {
        IntentIntegrator integrator = new IntentIntegrator(this);
        integrator.setDesiredBarcodeFormats(IntentIntegrator.QR_CODE);
        integrator.setPrompt("Scan the Boothwright QR code on your PC");
        integrator.setBeepEnabled(true);
        integrator.setOrientationLocked(true);
        integrator.setBarcodeImageEnabled(false);
        integrator.initiateScan();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        IntentResult result = IntentIntegrator.parseActivityResult(requestCode, resultCode, data);
        if (result == null) {
            super.onActivityResult(requestCode, resultCode, data);
            return;
        }
        String scanned = result.getContents();
        if (scanned == null || scanned.trim().isEmpty()) {
            hideSystemBars();
            return;
        }
        String candidate = scanned.trim();
        if (!isAllowedBoothUrl(candidate)) {
            Toast.makeText(this, "Not a Boothwright screen QR code.", Toast.LENGTH_LONG).show();
            if (lastUrl == null) {
                showConnectPage("That QR code is not a Boothwright screen link. Turn on Tablet guest screen in Boothwright -> Sharing and scan that QR code.", false);
            }
            hideSystemBars();
            return;
        }
        SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
        prefs.edit().putString(KEY_BOOTH_URL, candidate).apply();
        connectToBooth(candidate);
    }

    private void connectToBooth(String url) {
        lastUrl = url;
        activeBoothOrigin = originOf(url);
        scanOverlayButton.setVisibility(View.VISIBLE);
        webView.loadUrl(url);
        hideSystemBars();
    }

    private void showConnectPage(String message, boolean showRetry) {
        scanOverlayButton.setVisibility(View.GONE);
        String retryHtml = showRetry
            ? "<button class='sec' onclick='BoothApp.retry()'>Retry connection</button>"
            : "";
        String html = "<!doctype html><meta name=viewport content='width=device-width,initial-scale=1'>"
            + "<style>"
            + "html,body{height:100%;margin:0;background:#0c0d10;color:#f4f5f7;font:15px system-ui,sans-serif;}"
            + "body{display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;box-sizing:border-box;}"
            + "main{max-width:440px;padding:28px;border:1px solid #272b35;border-radius:12px;background:#14161b;}"
            + "h1{font-size:20px;margin:0 0 10px;font-weight:700;}"
            + "p{margin:0 0 20px;line-height:1.5;color:#9da4b2;}"
            + ".actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;}"
            + "button{height:44px;padding:0 22px;border-radius:8px;font:600 14px system-ui,sans-serif;cursor:pointer;border:0;}"
            + ".pri{background:#e5a93c;color:#111216;}"
            + ".sec{background:#1d2027;color:#f4f5f7;border:1px solid #3b4252;}"
            + "</style><main>"
            + "<h1>Boothwright Screen</h1>"
            + "<p>" + escapeHtml(message) + "</p>"
            + "<div class='actions'>"
            + "<button class='pri' onclick='BoothApp.scanQr()'>Scan Booth QR</button>"
            + retryHtml
            + "</div></main>";
        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
    }

    /** Only allow Boothwright /remote/ links on private LAN IPv4 (port 47626) or HTTPS. */
    static boolean isAllowedBoothUrl(String raw) {
        if (raw == null || raw.isEmpty()) return false;
        Uri uri = Uri.parse(raw);
        String scheme = uri.getScheme();
        String host = uri.getHost();
        String path = uri.getPath();
        if (scheme == null || host == null || path == null || !path.startsWith("/remote/")) {
            return false;
        }
        if ("https".equalsIgnoreCase(scheme)) {
            return true;
        }
        return "http".equalsIgnoreCase(scheme)
            && uri.getPort() == BOOTH_PORT
            && isPrivateLanHost(host);
    }

    private static boolean isPrivateLanHost(String host) {
        if ("127.0.0.1".equals(host) || "localhost".equalsIgnoreCase(host)) return true;
        String[] parts = host.split("\\.");
        if (parts.length != 4) return false;
        try {
            int a = Integer.parseInt(parts[0]);
            int b = Integer.parseInt(parts[1]);
            int c = Integer.parseInt(parts[2]);
            int d = Integer.parseInt(parts[3]);
            if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) return false;
            return a == 10 || (a == 192 && b == 168) || (a == 172 && b >= 16 && b <= 31);
        } catch (NumberFormatException ignored) {
            return false;
        }
    }

    private boolean isSameBoothOrigin(String target) {
        if (target == null || activeBoothOrigin == null) return false;
        String targetOrigin = originOf(target);
        return activeBoothOrigin.equals(targetOrigin);
    }

    private static String originOf(String raw) {
        Uri uri = Uri.parse(raw);
        if (uri.getScheme() == null || uri.getHost() == null) return null;
        int port = uri.getPort();
        return uri.getScheme().toLowerCase() + "://" + uri.getHost().toLowerCase() + (port > 0 ? ":" + port : "");
    }

    private static String escapeHtml(String text) {
        return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;");
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private final class BoothBridge {
        @JavascriptInterface
        public void scanQr() {
            runOnUiThread(MainActivity.this::launchQrScanner);
        }

        @JavascriptInterface
        public void retry() {
            runOnUiThread(() -> {
                if (lastUrl != null && isAllowedBoothUrl(lastUrl)) {
                    connectToBooth(lastUrl);
                } else {
                    launchQrScanner();
                }
            });
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        // Keep guests inside the booth kiosk screen.
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();
    }

    private void hideSystemBars() {
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }
}
