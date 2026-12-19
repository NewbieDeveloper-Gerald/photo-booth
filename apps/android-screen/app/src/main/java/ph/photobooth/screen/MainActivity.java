package ph.photobooth.screen;

import android.Manifest;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.DisplayMetrics;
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
import android.widget.TextView;
import android.widget.Toast;

import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.Preview;
import androidx.camera.lifecycle.ProcessCameraProvider;
import androidx.camera.view.PreviewView;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.google.common.util.concurrent.ListenableFuture;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.MultiFormatReader;
import com.google.zxing.NotFoundException;
import com.google.zxing.PlanarYUVLuminanceSource;
import com.google.zxing.Result;
import com.google.zxing.common.HybridBinarizer;

import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.EnumMap;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Boothwright guest screen for Android phones and tablets — connects via built-in CameraX QR scanner.
 *
 * <p>Uses CameraX + ZXing core directly (no legacy CaptureActivity, no Google Play Services, full
 * Android 7-15 compatibility). Scans the Boothwright QR code on local Wi-Fi and opens the full-screen
 * guest interface immediately.
 */
public class MainActivity extends AppCompatActivity {

    private static final String PREFS = "booth_screen_prefs";
    private static final String KEY_BOOTH_URL = "booth_url";
    private static final int BOOTH_PORT = 47626;
    private static final int REQ_CAMERA = 1001;

    private WebView webView;
    private Button scanOverlayButton;
    private FrameLayout scannerLayer;
    private PreviewView previewView;
    private TextView scannerStatusText;

    private ProcessCameraProvider cameraProvider;
    private ExecutorService cameraExecutor;
    private MultiFormatReader qrReader;
    private final AtomicBoolean scanHandled = new AtomicBoolean(false);

    private String activeBoothOrigin = null;
    private String lastUrl = null;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            lp.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            getWindow().setAttributes(lp);
        }

        cameraExecutor = Executors.newSingleThreadExecutor();
        qrReader = new MultiFormatReader();
        Map<DecodeHintType, Object> hints = new EnumMap<>(DecodeHintType.class);
        hints.put(DecodeHintType.POSSIBLE_FORMATS, Collections.singletonList(BarcodeFormat.QR_CODE));
        qrReader.setHints(hints);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0c0d10"));

        webView = createWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        scanOverlayButton = createOverlayButton("Scan QR", Gravity.TOP | Gravity.END, v -> requestAndOpenScanner());
        root.addView(scanOverlayButton);

        scannerLayer = createScannerLayer();
        scannerLayer.setVisibility(View.GONE);
        root.addView(scannerLayer, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
        hideSystemBars();

        String saved = getSharedPreferences(PREFS, MODE_PRIVATE).getString(KEY_BOOTH_URL, null);
        if (isAllowedBoothUrl(saved)) {
            connectToBooth(saved);
        } else {
            showConnectPage("Tap Scan Booth QR and point at the QR code shown in Boothwright (Sharing -> Tablet guest screen).", false);
        }
    }

    private WebView createWebView() {
        WebView view = new WebView(this);
        view.setBackgroundColor(Color.parseColor("#0c0d10"));
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        view.addJavascriptInterface(new BoothBridge(), "BoothApp");
        view.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest request) {
                String target = request == null || request.getUrl() == null ? null : request.getUrl().toString();
                return !isSameBoothOrigin(target);
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView v, String target) {
                return !isSameBoothOrigin(target);
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    showConnectPage("Could not reach the photo booth. Make sure this device is on the same Wi-Fi, then retry or scan a new QR code.", true);
                }
            }
        });
        return view;
    }

    private FrameLayout createScannerLayer() {
        FrameLayout layer = new FrameLayout(this);
        layer.setBackgroundColor(Color.parseColor("#050608"));

        previewView = new PreviewView(this);
        previewView.setImplementationMode(PreviewView.ImplementationMode.COMPATIBLE);
        layer.addView(previewView, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        // Responsive amber framing guide box that scales cleanly on phones and tablets in any orientation
        DisplayMetrics dm = getResources().getDisplayMetrics();
        int guideSize = Math.max(dp(180), Math.min(dp(260), (int) (Math.min(dm.widthPixels, dm.heightPixels) * 0.56f)));
        View guide = new View(this);
        GradientDrawable guideBorder = new GradientDrawable();
        guideBorder.setColor(Color.TRANSPARENT);
        guideBorder.setCornerRadius(dp(14));
        guideBorder.setStroke(dp(3), Color.parseColor("#e5a93c"));
        guide.setBackground(guideBorder);
        FrameLayout.LayoutParams guideParams = new FrameLayout.LayoutParams(guideSize, guideSize, Gravity.CENTER);
        layer.addView(guide, guideParams);

        scannerStatusText = new TextView(this);
        scannerStatusText.setText("Point at the Boothwright QR code on your PC");
        scannerStatusText.setTextColor(Color.parseColor("#f4f5f7"));
        scannerStatusText.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        scannerStatusText.setPadding(dp(16), dp(8), dp(16), dp(8));
        GradientDrawable pillBg = new GradientDrawable();
        pillBg.setColor(Color.parseColor("#cc14161b"));
        pillBg.setCornerRadius(dp(20));
        scannerStatusText.setBackground(pillBg);
        FrameLayout.LayoutParams textParams = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM | Gravity.CENTER_HORIZONTAL);
        textParams.setMargins(dp(16), 0, dp(16), dp(24));
        layer.addView(scannerStatusText, textParams);

        Button cancelButton = createOverlayButton("Cancel", Gravity.TOP | Gravity.END, v -> closeScanner());
        cancelButton.setAlpha(0.95f);
        layer.addView(cancelButton);

        return layer;
    }

    private Button createOverlayButton(String label, int gravity, View.OnClickListener onClick) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        button.setTextColor(Color.parseColor("#f4f5f7"));
        button.setAlpha(0.84f);
        button.setMinWidth(0);
        button.setMinimumWidth(0);
        button.setMinHeight(0);
        button.setMinimumHeight(0);

        GradientDrawable bg = new GradientDrawable();
        bg.setColor(Color.parseColor("#d914161b"));
        bg.setCornerRadius(dp(8));
        bg.setStroke(dp(1), Color.parseColor("#3b4252"));
        button.setBackground(bg);
        button.setPadding(dp(12), dp(6), dp(12), dp(6));

        FrameLayout.LayoutParams params = new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.WRAP_CONTENT, FrameLayout.LayoutParams.WRAP_CONTENT, gravity);
        params.setMargins(dp(12), dp(10), dp(12), dp(10));
        button.setLayoutParams(params);
        button.setOnClickListener(onClick);
        return button;
    }

    private void requestAndOpenScanner() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            openScanner();
        } else {
            ActivityCompat.requestPermissions(this, new String[]{Manifest.permission.CAMERA}, REQ_CAMERA);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, @NonNull String[] permissions, @NonNull int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_CAMERA) {
            if (grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                openScanner();
            } else {
                Toast.makeText(this, "Camera permission is required to scan the booth QR code.", Toast.LENGTH_LONG).show();
            }
        }
    }

    private void openScanner() {
        scanHandled.set(false);
        scannerStatusText.setText("Point at the Boothwright QR code on your PC");
        scannerLayer.setVisibility(View.VISIBLE);
        scanOverlayButton.setVisibility(View.GONE);
        hideSystemBars();

        try {
            ListenableFuture<ProcessCameraProvider> future = ProcessCameraProvider.getInstance(this);
            future.addListener(() -> {
                try {
                    cameraProvider = future.get();
                    bindScannerCamera();
                } catch (Throwable err) {
                    runOnUiThread(() -> {
                        closeScanner();
                        Toast.makeText(this, "Camera failed to start: " + err.getMessage(), Toast.LENGTH_LONG).show();
                    });
                }
            }, ContextCompat.getMainExecutor(this));
        } catch (Throwable err) {
            closeScanner();
            Toast.makeText(this, "Camera unavailable: " + err.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void bindScannerCamera() {
        if (cameraProvider == null || isFinishing() || isDestroyed()) return;
        cameraProvider.unbindAll();

        Preview preview = new Preview.Builder().build();
        preview.setSurfaceProvider(previewView.getSurfaceProvider());

        ImageAnalysis analysis = new ImageAnalysis.Builder()
            .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
            .build();
        analysis.setAnalyzer(cameraExecutor, this::analyzeFrame);

        try {
            CameraSelector selector = cameraProvider.hasCamera(CameraSelector.DEFAULT_BACK_CAMERA)
                ? CameraSelector.DEFAULT_BACK_CAMERA
                : CameraSelector.DEFAULT_FRONT_CAMERA;
            cameraProvider.bindToLifecycle(this, selector, preview, analysis);
        } catch (Throwable err) {
            closeScanner();
            Toast.makeText(this, "Could not bind camera: " + err.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    private void analyzeFrame(@NonNull ImageProxy image) {
        try {
            if (scanHandled.get()) return;
            ImageProxy.PlaneProxy plane = image.getPlanes()[0];
            ByteBuffer buffer = plane.getBuffer();
            int width = image.getWidth();
            int height = image.getHeight();
            int rowStride = plane.getRowStride();

            byte[] data = new byte[width * height];
            if (rowStride == width) {
                buffer.get(data, 0, data.length);
            } else {
                byte[] row = new byte[rowStride];
                for (int y = 0; y < height; y++) {
                    int remaining = Math.min(rowStride, buffer.remaining());
                    buffer.get(row, 0, remaining);
                    System.arraycopy(row, 0, data, y * width, Math.min(width, remaining));
                }
            }

            PlanarYUVLuminanceSource source = new PlanarYUVLuminanceSource(
                data, width, height, 0, 0, width, height, false);
            BinaryBitmap bitmap = new BinaryBitmap(new HybridBinarizer(source));
            Result decoded = qrReader.decodeWithState(bitmap);
            if (decoded != null && decoded.getText() != null) {
                onQrDecoded(decoded.getText().trim());
            }
        } catch (NotFoundException ignored) {
            // Normal when no QR code is in frame.
        } catch (Throwable ignored) {
            // Ignore transient frame decode issues.
        } finally {
            qrReader.reset();
            image.close();
        }
    }

    private void onQrDecoded(String candidate) {
        if (!isAllowedBoothUrl(candidate)) {
            runOnUiThread(() -> scannerStatusText.setText("Not a Boothwright QR — scan the Tablet guest screen QR"));
            return;
        }
        if (!scanHandled.compareAndSet(false, true)) return;
        runOnUiThread(() -> {
            closeScanner();
            SharedPreferences prefs = getSharedPreferences(PREFS, MODE_PRIVATE);
            prefs.edit().putString(KEY_BOOTH_URL, candidate).apply();
            connectToBooth(candidate);
        });
    }

    private void closeScanner() {
        try {
            if (cameraProvider != null) {
                cameraProvider.unbindAll();
            }
        } catch (Throwable ignored) {
        }
        scannerLayer.setVisibility(View.GONE);
        if (lastUrl != null) {
            scanOverlayButton.setVisibility(View.VISIBLE);
        }
        hideSystemBars();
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
            + "main{max-width:460px;padding:28px;border:1px solid #272b35;border-radius:12px;background:#14161b;}"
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
            runOnUiThread(MainActivity.this::requestAndOpenScanner);
        }

        @JavascriptInterface
        public void retry() {
            runOnUiThread(() -> {
                if (lastUrl != null && isAllowedBoothUrl(lastUrl)) {
                    connectToBooth(lastUrl);
                } else {
                    requestAndOpenScanner();
                }
            });
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (scannerLayer != null && scannerLayer.getVisibility() == View.VISIBLE) {
            try {
                if (cameraProvider != null) cameraProvider.unbindAll();
            } catch (Throwable ignored) {
            }
        }
    }

    @Override
    protected void onDestroy() {
        super.onDestroy();
        if (cameraExecutor != null) cameraExecutor.shutdownNow();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (scannerLayer != null && scannerLayer.getVisibility() == View.VISIBLE) {
            closeScanner();
        }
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
