package com.xiqiao.farm;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * 溪桥小农庄 Android 壳（v2.11）。
 *
 * 职责只有三件事：
 *   1. 用 https://appassets.androidplatform.net/assets/ 虚拟域名托管本地 Web 资源
 *      （本地 https 虚拟源 → 安全上下文，crypto.subtle 可用，热更新校验 sha256 需要）
 *   2. 首次启动把 APK 内 assets/web 复制到 filesDir/web/bundled；之后热更新解压到 web/versions/<v>，
 *      通过 filesDir/web/current 切换当前生效目录
 *   3. 注入 window.XiqiaoUpdater 桥（UpdaterBridge）：分块接收更新包 → 校验 → 解压 → 切版本 → 重载
 *
 * 网页端（farm-game-v2）负责：启动检查 version.json → 有新版显示全屏进度条 → 下载 → 校验 → 调桥接安装 → 重启。
 * 编码约束：不用 lambda（JDK 21 + 部分 d8 版本对 lambda 合成类会 NPE），全部匿名内部类。
 */
public class MainActivity extends Activity {

    public static final String HOST = "appassets.androidplatform.net";
    public static final String BASE_URL = "https://" + HOST + "/assets/";
    private static final String PREFS = "xiqiao_farm";

    private WebView webView;
    private SharedPreferences prefs;
    private File webRoot;      // filesDir/web
    private File activeDir;    // 当前生效的资源目录（bundled 或 versions/<v>）

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        webRoot = new File(getFilesDir(), "web");

        prepareWebAssets();
        buildWebView();
    }

    // ------------------------------------------------------------ 资源准备与版本切换

    private String apkVersionName() {
        try {
            PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            return pi.versionName == null ? "0" : pi.versionName;
        } catch (Exception e) {
            return "0";
        }
    }

    /** 首次启动 / APK 升级后：复制内置资源、清空旧热更新版本、current 指向 bundled */
    private void prepareWebAssets() {
        String apkVer = apkVersionName();
        File bundled = new File(webRoot, "bundled");
        File currentFile = new File(webRoot, "current");
        boolean freshInstall = !bundled.exists() || !new File(bundled, "index.html").exists();
        String lastApk = prefs.getString("apk_version", "");
        if (freshInstall || !apkVer.equals(lastApk)) {
            try {
                UpdaterBridge.copyBundled(this, bundled);
            } catch (Exception e) {
                android.util.Log.e("XiqiaoFarm", "copyBundled failed: " + e.getMessage());
            }
            UpdaterBridge.deleteRecursive(new File(webRoot, "versions"));
            try {
                currentFile.getParentFile().mkdirs();
                java.io.FileOutputStream fo = new java.io.FileOutputStream(currentFile);
                fo.write("bundled".getBytes("UTF-8"));
                fo.close();
            } catch (Exception ignored) { }
            prefs.edit().putString("apk_version", apkVer).apply();
        }
        activeDir = resolveActiveDir();
    }

    private File resolveActiveDir() {
        File bundled = new File(webRoot, "bundled");
        String cur = readCurrentVersion();
        if (cur != null && !cur.isEmpty() && !"bundled".equals(cur)) {
            File v = new File(new File(webRoot, "versions"), cur);
            if (new File(v, "index.html").exists()) return v;
        }
        return bundled;
    }

    /** 当前生效版本号："bundled" 或热更新版本号（如 "2.12.0"） */
    public String readCurrentVersion() {
        try {
            File f = new File(webRoot, "current");
            if (!f.exists()) return "bundled";
            FileInputStream in = new FileInputStream(f);
            byte[] buf = new byte[(int) f.length()];
            int n = in.read(buf);
            in.close();
            String s = new String(buf, 0, Math.max(0, n), "UTF-8").trim();
            return s.isEmpty() ? "bundled" : s;
        } catch (Exception e) {
            return "bundled";
        }
    }

    public File currentWebDir() {
        return activeDir != null ? activeDir : new File(webRoot, "bundled");
    }

    /** 热更新安装完成后由桥调用：重新加载页面（切到新的 activeDir） */
    public void reloadGame() {
        activeDir = resolveActiveDir();
        if (webView != null) {
            webView.clearCache(true);
            webView.loadUrl(startUrl());
        }
    }

    /**
     * 启动地址。调试/测试用 intent extra（不影响正常启动）：
     *   --es manifest <url>  覆盖 version.json 地址
     *   --es ver <version>   假装当前版本较旧（验证强制更新流程）
     *   --es update <mode>   传给网页的 ?update=（如 demo）
     */
    private boolean debugExtrasUsed = false;

    private String startUrl() {
        // 调试 extra 只在首次加载生效；热更新后的重启用干净地址，避免 ?ver= 造成反复更新
        if (debugExtrasUsed) return BASE_URL + "index.html";
        debugExtrasUsed = true;
        StringBuilder sb = new StringBuilder(BASE_URL).append("index.html");
        String sep = "?";
        String[] keys = new String[]{"manifest", "ver", "update"};
        for (int i = 0; i < keys.length; i++) {
            String v = getIntent() == null ? null : getIntent().getStringExtra(keys[i]);
            if (v != null && v.length() > 0) {
                sb.append(sep).append(keys[i]).append("=").append(android.net.Uri.encode(v));
                sep = "&";
            }
        }
        return sb.toString();
    }

    // ------------------------------------------------------------ WebView

    @SuppressLint("SetJavaScriptEnabled")
    private void buildWebView() {
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#14261f"));

        webView = new WebView(this);
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);                 // localStorage 存档
        ws.setDatabaseEnabled(true);
        ws.setMediaPlaybackRequiresUserGesture(false); // BGM 自动播放
        ws.setLoadWithOverviewMode(true);
        ws.setUseWideViewPort(true);
        ws.setSupportZoom(false);
        ws.setBuiltInZoomControls(false);
        ws.setDisplayZoomControls(false);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        // 仅调试 extra（manifest/ver/update）时允许明文联调（如 http://10.0.2.2 本地测试服务器）；正常启动强制 HTTPS
        boolean testMode = getIntent() != null && (getIntent().hasExtra("manifest") || getIntent().hasExtra("ver") || getIntent().hasExtra("update"));
        ws.setMixedContentMode(testMode ? WebSettings.MIXED_CONTENT_ALWAYS_ALLOW : WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        ws.setCacheMode(WebSettings.LOAD_DEFAULT);
        ws.setTextZoom(100);
        if (Build.VERSION.SDK_INT >= 26) {
            ws.setSafeBrowsingEnabled(false);
        }

        // 网页 console → logcat（WebView 排查问题入口）
        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage msg) {
                android.util.Log.d("XiqiaoWeb", msg.message() + " @" + msg.lineNumber());
                return true;
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return intercept(request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String url = request.getUrl() == null ? "" : request.getUrl().toString();
                // 本地资源在 App 内打开；其它外链（如新版 APK 下载）交给系统浏览器
                if (url.startsWith(BASE_URL)) return false;
                try {
                    startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, android.net.Uri.parse(url)));
                } catch (Exception ignored) { }
                return true;
            }
        });

        webView.addJavascriptInterface(new UpdaterBridge(this), "XiqiaoUpdater");

        root.addView(webView, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        // 沉浸式全屏（隐藏状态栏，内容延伸到刘海区域）
        getWindow().setStatusBarColor(Color.parseColor("#14261f"));
        getWindow().setNavigationBarColor(Color.parseColor("#14261f"));
        if (Build.VERSION.SDK_INT >= 28) {
            getWindow().getAttributes().layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        }
        applyImmersive();

        webView.loadUrl(startUrl());
    }

    private void applyImmersive() {
        View decor = getWindow().getDecorView();
        decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applyImmersive();
    }

    // ------------------------------------------------------------ 本地资源拦截（https://appassets.androidplatform.net/assets/...）

    private WebResourceResponse intercept(WebResourceRequest request) {
        android.net.Uri uri = request.getUrl();
        if (uri == null) return null;
        if (!HOST.equals(uri.getHost())) return null; // 线上请求（version.json / bundle / 埋点）走网络
        String path = uri.getPath();
        if (path == null) path = "/";
        if (path.startsWith("/assets/")) path = path.substring("/assets/".length());
        else if (path.equals("/assets")) path = "";
        else path = path.startsWith("/") ? path.substring(1) : path;

        // 防目录穿越
        if (path.contains("..")) return notFound();
        if (path.isEmpty() || path.endsWith("/")) path = path + "index.html";
        File dir = currentWebDir();
        File file = new File(dir, path);
        if (!file.exists() || file.isDirectory()) {
            // 无扩展名路径回退到 index.html
            if (!path.contains(".")) file = new File(dir, "index.html");
            if (!file.exists()) return notFound();
        }
        String mime = mimeOf(path);
        boolean text = mime.startsWith("text/") || mime.contains("javascript") || mime.contains("json") || mime.contains("svg");
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-cache");
        headers.put("Access-Control-Allow-Origin", "*");
        try {
            long len = file.length();
            String range = request.getRequestHeaders() == null ? null : request.getRequestHeaders().get("Range");
            if (range != null && range.startsWith("bytes=") && len > 0) {
                String spec = range.substring("bytes=".length());
                int dash = spec.indexOf('-');
                long start = 0;
                long end = len - 1;
                try {
                    String a = dash > 0 ? spec.substring(0, dash) : "";
                    String b = dash >= 0 ? spec.substring(dash + 1) : "";
                    if (!a.isEmpty()) start = Long.parseLong(a);
                    if (!b.isEmpty()) end = Long.parseLong(b);
                } catch (NumberFormatException ignored) { }
                if (start < 0) start = 0;
                if (end >= len) end = len - 1;
                if (start > end) {
                    headers.put("Content-Range", "bytes */" + len);
                    return new WebResourceResponse(mime, text ? "utf-8" : null, 416, "Range Not Satisfiable", headers, new ByteArrayInputStream(new byte[0]));
                }
                FileInputStream in = new FileInputStream(file);
                long skip = start;
                while (skip > 0) {
                    long s = in.skip(skip);
                    if (s <= 0) break;
                    skip -= s;
                }
                headers.put("Content-Range", "bytes " + start + "-" + end + "/" + len);
                headers.put("Accept-Ranges", "bytes");
                headers.put("Content-Length", String.valueOf(end - start + 1));
                return new WebResourceResponse(mime, text ? "utf-8" : null, 206, "Partial Content", headers, new LimitedInputStream(in, end - start + 1));
            }
            headers.put("Accept-Ranges", "bytes");
            headers.put("Content-Length", String.valueOf(len));
            return new WebResourceResponse(mime, text ? "utf-8" : null, 200, "OK", headers, new FileInputStream(file));
        } catch (FileNotFoundException e) {
            return notFound();
        } catch (IOException e) {
            return notFound();
        }
    }

    private static WebResourceResponse notFound() {
        Map<String, String> headers = new HashMap<String, String>();
        headers.put("Cache-Control", "no-store");
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", headers,
                new ByteArrayInputStream("Not Found".getBytes()));
    }

    private static String mimeOf(String path) {
        String p = path.toLowerCase();
        if (p.endsWith(".html") || p.endsWith(".htm")) return "text/html";
        if (p.endsWith(".js") || p.endsWith(".mjs")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".json")) return "application/json";
        if (p.endsWith(".woff2")) return "font/woff2";
        if (p.endsWith(".woff")) return "font/woff";
        if (p.endsWith(".ttf")) return "font/ttf";
        if (p.endsWith(".mp3")) return "audio/mpeg";
        if (p.endsWith(".ogg")) return "audio/ogg";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".txt")) return "text/plain";
        if (p.endsWith(".webmanifest") || p.endsWith(".map")) return "application/json";
        return "application/octet-stream";
    }

    /** 限制最多读 n 字节的输入流（Range 响应用） */
    private static class LimitedInputStream extends InputStream {
        private final InputStream in;
        private long remaining;
        LimitedInputStream(InputStream in, long limit) { this.in = in; this.remaining = limit; }
        @Override public int read() throws IOException {
            if (remaining <= 0) return -1;
            int b = in.read();
            if (b >= 0) remaining--;
            return b;
        }
        @Override public int read(byte[] b, int off, int len) throws IOException {
            if (remaining <= 0) return -1;
            int want = (int) Math.min(len, remaining);
            int n = in.read(b, off, want);
            if (n > 0) remaining -= n;
            return n;
        }
        @Override public void close() throws IOException { in.close(); }
    }

    // ------------------------------------------------------------ 生命周期：切后台停音乐

    @Override
    protected void onPause() {
        super.onPause();
        if (webView != null) webView.evaluateJavascript("window.__farmAudioPause && window.__farmAudioPause()", null);
    }

    @Override
    protected void onResume() {
        super.onResume();
        applyImmersive();
        if (webView != null) webView.evaluateJavascript("window.__farmAudioResume && window.__farmAudioResume()", null);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
