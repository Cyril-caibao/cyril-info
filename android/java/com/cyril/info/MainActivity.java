package com.cyril.info;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * CyrilInfo · 网络拓扑绘制 / 流量仿真 / PoC 归档与漏洞评估报告
 *
 * 纯离线单 Activity + WebView 架构：所有页面、CSS、JS 与图标全部打包在 assets/index.html 中。
 * 原生层只负责四件 WebView 无法独立完成的事：
 *   1. 文件选择（<input type="file"> → ACTION_GET_CONTENT，PoC / 自定义图标 / 项目 JSON）
 *   2. 下载保存（报告 HTML / Markdown、PoC、项目 JSON、自定义图标 → 系统「下载/CyrilInfo」）
 *   3. 系统打印 / 另存为 PDF（离屏 WebView 加载独立报告 HTML → PrintManager）
 *   4. 系统返回键 / 手势返回（优先交给页面内 handleAndroidBack() 关闭弹窗、抽屉或取消选中）
 */
public class MainActivity extends Activity {
    private static final String TAG = "CyrilInfo";
    private static final String APP_ORIGIN = "https://appassets.androidplatform.net/";
    private static final String APP_ASSET = "index.html";
    private static final int REQ_FILE_CHOOSER = 4201;

    private FrameLayout root;
    private WebView webView;
    private ValueCallback<Uri[]> filePathCallback;
    private final List<WebView> printViews = new ArrayList<>();
    private boolean backPending = false;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface", "ClickableViewAccessibility"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        configureWindow();

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#050B15"));
        root.setLayoutParams(new ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#050B15"));
        webView.setLayoutParams(new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        root.addView(webView);
        setContentView(root);

        configureWebView();
        webView.addJavascriptInterface(new NativeBridge(), "CyrilNative");

        String html = readAsset(APP_ASSET);
        if (html == null) {
            Toast.makeText(this, "内置页面载入失败，请重新安装应用", Toast.LENGTH_LONG).show();
            finish();
            return;
        }
        // 通过固定 https 源载入离线 HTML，使 IndexedDB / localStorage / crypto.subtle 拥有稳定安全上下文
        webView.loadDataWithBaseURL(APP_ORIGIN, html, "text/html", "utf-8", APP_ORIGIN);
    }

    private void configureWindow() {
        Window window = getWindow();
        window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
        int bg = Color.parseColor("#050B15");
        window.setStatusBarColor(bg);
        window.setNavigationBarColor(bg);
        // 深色顶栏配浅色图标
        window.getDecorView().setSystemUiVisibility(0);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView() {
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        // 显式关闭 file:// 页面的跨源访问（与 Android 官方本地内容安全建议一致）
        s.setAllowFileAccessFromFileURLs(false);
        s.setAllowUniversalAccessFromFileURLs(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(false);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            s.setSafeBrowsingEnabled(true);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            s.setForceDark(WebSettings.FORCE_DARK_OFF);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            s.setAlgorithmicDarkeningAllowed(false);
        }

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (isAppUrl(uri)) return false;
                openExternal(uri);
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) {
                    try { filePathCallback.onReceiveValue(null); } catch (Throwable ignored) { }
                    filePathCallback = null;
                }
                filePathCallback = callback;
                try {
                    Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(Intent.createChooser(intent, "选择文件 · CyrilInfo"), REQ_FILE_CHOOSER);
                    return true;
                } catch (ActivityNotFoundException | SecurityException e) {
                    Log.e(TAG, "file chooser unavailable", e);
                    filePathCallback = null;
                    if (callback != null) callback.onReceiveValue(null);
                    Toast.makeText(MainActivity.this, "没有可用的文件选择器", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }

            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                // 本应用不使用摄像头 / 麦克风 / 地理位置等网页权限
                request.deny();
            }
        });
    }

    private boolean isAppUrl(Uri uri) {
        if (uri == null || uri.getScheme() == null || uri.getHost() == null) return false;
        return "https".equalsIgnoreCase(uri.getScheme()) && "appassets.androidplatform.net".equalsIgnoreCase(uri.getHost());
    }

    private void openExternal(Uri uri) {
        if (uri == null || uri.getScheme() == null) return;
        String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
        if (!("http".equals(scheme) || "https".equals(scheme) || "mailto".equals(scheme) || "tel".equals(scheme))) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
        } catch (Throwable t) {
            Toast.makeText(this, "无法打开外部链接", Toast.LENGTH_SHORT).show();
        }
    }

    private String readAsset(String name) {
        try (InputStream in = getAssets().open(name);
             ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return new String(out.toByteArray(), StandardCharsets.UTF_8);
        } catch (Throwable t) {
            Log.e(TAG, "readAsset failed", t);
            return null;
        }
    }

    /* ==================== 文件选择结果 ==================== */

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == REQ_FILE_CHOOSER) {
            ValueCallback<Uri[]> callback = filePathCallback;
            filePathCallback = null;
            if (callback != null) {
                Uri[] results = null;
                if (resultCode == RESULT_OK && data != null) {
                    try {
                        results = WebChromeClient.FileChooserParams.parseResult(resultCode, data);
                    } catch (Throwable t) {
                        Log.e(TAG, "parse file chooser result failed", t);
                        results = null;
                    }
                }
                callback.onReceiveValue(results);
            }
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    /* ==================== 原生桥：保存 / 打印 ==================== */

    private final class NativeBridge {
        /**
         * 保存 base64 文件内容。返回值前缀："OK:<显示路径>" 或 "ERR:<原因>"（与前端 js4_findings.js 契约一致）。
         * Android 10+ 写入系统「下载/CyrilInfo」（MediaStore，无需存储权限）；Android 8/9 写入应用专属下载目录。
         */
        @JavascriptInterface
        public String saveBase64(String rawName, String rawMime, String base64) {
            try {
                if (base64 == null || base64.trim().isEmpty()) return "ERR:文件内容为空";
                String b64 = base64.trim();
                int comma = b64.indexOf(',');
                if (b64.startsWith("data:") && comma > 0) b64 = b64.substring(comma + 1);
                byte[] bytes = Base64.decode(b64, Base64.DEFAULT);
                String name = sanitizeName(rawName);
                String mime = sanitizeMime(rawMime);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    return saveToPublicDownloads(name, mime, bytes);
                }
                return saveToAppDownloads(name, bytes);
            } catch (IllegalArgumentException e) {
                return "ERR:文件数据编码无效";
            } catch (Throwable t) {
                Log.e(TAG, "saveBase64 failed", t);
                return "ERR:" + safeMessage(t);
            }
        }

        /**
         * 调起系统打印 / 另存为 PDF。返回值："OK:..." 或 "ERR:<原因>"。
         * 必须同步返回给 JS，因此用 CountDownLatch 等页面在离屏 WebView 中加载完成并调起 PrintManager。
         */
        @JavascriptInterface
        public String printReport(final String html, final String jobName) {
            if (html == null || html.trim().isEmpty()) return "ERR:报告内容为空";
            final String job = sanitizeJobName(jobName);
            final CountDownLatch latch = new CountDownLatch(1);
            final String[] result = new String[1];

            runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        final WebView printView = new WebView(MainActivity.this);
                        printView.setBackgroundColor(Color.WHITE);
                        printView.setAlpha(0.01f);
                        printView.setClickable(false);
                        printView.setFocusable(false);
                        WebSettings ps = printView.getSettings();
                        ps.setJavaScriptEnabled(false);
                        ps.setAllowFileAccess(false);
                        ps.setAllowContentAccess(false);
                        ps.setBlockNetworkLoads(true);
                        ps.setLoadsImagesAutomatically(true);
                        ps.setDefaultTextEncodingName("utf-8");
                        printView.setWebViewClient(new WebViewClient() {
                            private boolean started = false;

                            @Override
                            public void onPageFinished(WebView view, String url) {
                                if (started) return;
                                started = true;
                                try {
                                    PrintManager pm = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                                    if (pm == null) throw new IOException("系统打印服务不可用");
                                    PrintDocumentAdapter adapter = view.createPrintDocumentAdapter(job);
                                    PrintAttributes attrs = new PrintAttributes.Builder()
                                            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                                            .setResolution(new PrintAttributes.Resolution("cyrilinfo-300dpi", "300 dpi", 300, 300))
                                            .setColorMode(PrintAttributes.COLOR_MODE_COLOR)
                                            .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                                            .build();
                                    pm.print(job, adapter, attrs);
                                    result[0] = "OK:";
                                } catch (Throwable t) {
                                    Log.e(TAG, "print failed", t);
                                    result[0] = "ERR:" + safeMessage(t);
                                } finally {
                                    latch.countDown();
                                }
                            }
                        });
                        // 以 1×1 不可见挂载：确保页面完成布局，同时不影响主界面
                        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(1, 1);
                        root.addView(printView, lp);
                        printViews.add(printView);
                        printView.loadDataWithBaseURL(APP_ORIGIN, html, "text/html", "utf-8", APP_ORIGIN);
                    } catch (Throwable t) {
                        Log.e(TAG, "create print webview failed", t);
                        result[0] = "ERR:" + safeMessage(t);
                        latch.countDown();
                    }
                }
            });

            try {
                latch.await(8, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                return "ERR:打印任务被中断";
            }
            return result[0] == null ? "OK:" : result[0];
        }
    }

    private String saveToPublicDownloads(String name, String mime, byte[] bytes) {
        ContentResolver resolver = getContentResolver();
        Uri uri = null;
        try {
            ContentValues values = new ContentValues();
            values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
            values.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/CyrilInfo");
            values.put(MediaStore.MediaColumns.IS_PENDING, 1);
            uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) throw new IOException("系统下载目录不可用");
            try (OutputStream os = resolver.openOutputStream(uri)) {
                if (os == null) throw new IOException("无法写入下载目录");
                os.write(bytes);
                os.flush();
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.MediaColumns.IS_PENDING, 0);
            resolver.update(uri, done, null, null);

            String actualName = name;
            try (Cursor c = resolver.query(uri, new String[]{MediaStore.MediaColumns.DISPLAY_NAME}, null, null, null)) {
                if (c != null && c.moveToFirst()) {
                    String d = c.getString(0);
                    if (d != null && !d.trim().isEmpty()) actualName = d;
                }
            } catch (Throwable ignored) { }
            return "OK:下载/CyrilInfo/" + actualName;
        } catch (Throwable t) {
            if (uri != null) {
                try { resolver.delete(uri, null, null); } catch (Throwable ignored) { }
            }
            Log.e(TAG, "saveToPublicDownloads failed", t);
            return "ERR:" + safeMessage(t);
        }
    }

    private String saveToAppDownloads(String name, byte[] bytes) {
        File dir = null;
        try {
            File base = getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
            if (base != null) dir = new File(base, "CyrilInfo");
            if (dir == null) dir = new File(getFilesDir(), "CyrilInfo");
            if (!dir.exists() && !dir.mkdirs()) return "ERR:无法创建保存目录";
            File file = new File(dir, name);
            File tmp = new File(dir, name + ".part");
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(bytes);
                fos.flush();
                try { fos.getFD().sync(); } catch (Throwable ignored) { }
            }
            if (file.exists() && !file.delete()) {
                // 覆盖失败时直接原地写入
                try (FileOutputStream fos = new FileOutputStream(file)) { fos.write(bytes); fos.flush(); }
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
                return "OK:" + file.getAbsolutePath();
            }
            if (!tmp.renameTo(file)) {
                try (FileOutputStream fos = new FileOutputStream(file)) { fos.write(bytes); fos.flush(); }
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
            }
            return "OK:" + file.getAbsolutePath();
        } catch (Throwable t) {
            Log.e(TAG, "saveToAppDownloads failed", t);
            return "ERR:" + safeMessage(t);
        }
    }

    private static String sanitizeName(String rawName) {
        String n = rawName == null ? "" : rawName.trim();
        n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        n = n.replaceAll("\\s+", " ");
        n = n.replaceAll("\\.{2,}", ".");
        if (n.isEmpty() || ".".equals(n)) n = "CyrilInfo_File.bin";
        if (n.length() > 100) {
            int dot = n.lastIndexOf('.');
            String ext = (dot > 0 && n.length() - dot <= 10) ? n.substring(dot) : "";
            n = n.substring(0, Math.max(1, 100 - ext.length())) + ext;
        }
        return n;
    }

    private static String sanitizeJobName(String raw) {
        String n = raw == null ? "" : raw.trim();
        n = n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
        if (n.isEmpty()) n = "CyrilInfo_Report";
        return n.length() > 80 ? n.substring(0, 80) : n;
    }

    private static String sanitizeMime(String rawMime) {
        String m = rawMime == null ? "" : rawMime.trim();
        if (m.matches("[A-Za-z0-9][A-Za-z0-9.+-]*/[A-Za-z0-9][A-Za-z0-9.+-]*")) return m;
        return "application/octet-stream";
    }

    private static String safeMessage(Throwable t) {
        String msg = t == null ? "" : t.getMessage();
        if (msg == null || msg.trim().isEmpty()) msg = t == null ? "未知错误" : t.getClass().getSimpleName();
        msg = msg.replace('\n', ' ').replace('\r', ' ').trim();
        return msg.length() > 180 ? msg.substring(0, 180) : msg;
    }

    /* ==================== 返回键 / 生命周期 ==================== */

    @Override
    public void onBackPressed() {
        if (webView == null) {
            super.onBackPressed();
            return;
        }
        if (backPending) return;
        backPending = true;
        webView.evaluateJavascript(
                "(function(){try{return !!(window.handleAndroidBack && window.handleAndroidBack());}catch(e){return false;}})()",
                new ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        backPending = false;
                        if (!"true".equals(value)) {
                            MainActivity.super.onBackPressed();
                        }
                    }
                });
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            try { webView.onPause(); } catch (Throwable ignored) { }
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            try { webView.onResume(); } catch (Throwable ignored) { }
        }
    }

    @Override
    protected void onDestroy() {
        filePathCallback = null;
        for (WebView pv : printViews) {
            try {
                if (root != null) root.removeView(pv);
                pv.destroy();
            } catch (Throwable ignored) { }
        }
        printViews.clear();
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.removeJavascriptInterface("CyrilNative");
                webView.setWebChromeClient(null);
                webView.setWebViewClient(new WebViewClient());
                webView.destroy();
            } catch (Throwable ignored) { }
            webView = null;
        }
        super.onDestroy();
    }
}