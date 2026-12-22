package com.xiqiao.farm;

import android.webkit.JavascriptInterface;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * 网页 ↔ 原生 热更新桥（window.XiqiaoUpdater）。
 *
 * 网页端（src/core/updater.js）协议：
 *   beginBundle(version, sha256, byteLength)  → 重置临时 zip
 *   appendBundle(base64Chunk)                 → 分块追加（每块 384KB 原始字节的 base64）
 *   finishBundle()                            → 校验 sha256 → 解压到版本目录 → 切 current → 返回 {"ok":true}
 *   restart()                                 → 重新加载 WebView（切到新版本资源）
 *   currentVersion() / pendingVersion()       → 调试用
 *
 * 目录约定（filesDir 下）：
 *   web/bundled/      安装包自带资源（首次启动复制出来；只读语义，不直接改）
 *   web/versions/<v>/ 热更新下载并解压出的版本资源
 *   web/current       文本文件，记录当前生效版本号（"bundled" 或 "2.11.0"）
 *   web/tmp/bundle.zip 下载中的临时包
 *
 * 注意：本类不用 lambda（全部匿名内部类），与参考工程一致——JDK 21 的 lambda 合成类
 * 在部分 d8 版本上会 NPE；保持传统写法最稳。
 */
public class UpdaterBridge {

    private final MainActivity activity;

    // 一次下载会话的状态
    private File tmpZip;
    private FileOutputStream tmpOut;
    private String pendingVersion;
    private String pendingSha;
    private long pendingLen;
    private long written;

    UpdaterBridge(MainActivity activity) {
        this.activity = activity;
    }

    /** 网页据此判断壳是否支持热更新 */
    @JavascriptInterface
    public boolean available() {
        return true;
    }

    @JavascriptInterface
    public String platform() {
        return "android-" + android.os.Build.VERSION.RELEASE;
    }

    @JavascriptInterface
    public String currentVersion() {
        return activity.readCurrentVersion();
    }

    @JavascriptInterface
    public synchronized String beginBundle(String version, String sha256, long byteLength) {
        closeTmpOut();
        try {
            // 版本号只允许数字/字母/点/短横线/下划线，防止路径穿越
            String safeVer = version == null ? "" : version.replaceAll("[^0-9A-Za-z._-]", "");
            if (safeVer.isEmpty() || safeVer.startsWith(".")) return err("非法版本号");
            File dir = new File(activity.getFilesDir(), "web/tmp");
            if (!dir.exists()) dir.mkdirs();
            tmpZip = new File(dir, "bundle-" + safeVer + ".zip");
            if (tmpZip.exists()) tmpZip.delete();
            tmpOut = new FileOutputStream(tmpZip);
            pendingVersion = safeVer;
            pendingSha = sha256 == null ? "" : sha256.toLowerCase();
            pendingLen = byteLength;
            written = 0;
            return "{\"ok\":true}";
        } catch (Exception e) {
            return err("无法创建临时文件: " + e.getMessage());
        }
    }

    @JavascriptInterface
    public synchronized String appendBundle(String base64Chunk) {
        if (tmpOut == null) return err("尚未调用 beginBundle");
        try {
            byte[] data = android.util.Base64.decode(base64Chunk, android.util.Base64.DEFAULT);
            tmpOut.write(data);
            written += data.length;
            return "{\"ok\":true}";
        } catch (Exception e) {
            return err("写入失败: " + e.getMessage());
        }
    }

    @JavascriptInterface
    public synchronized String finishBundle() {
        closeTmpOut();
        if (tmpZip == null || !tmpZip.exists()) return err("没有待安装的更新包");
        if (pendingLen > 0 && written != pendingLen) return err("更新包大小不符: " + written + " / " + pendingLen);
        try {
            String sha = sha256(tmpZip);
            if (pendingSha != null && pendingSha.length() > 0 && !sha.equalsIgnoreCase(pendingSha)) {
                tmpZip.delete();
                return err("更新包校验失败（sha256 不匹配）");
            }
            File versionsDir = new File(activity.getFilesDir(), "web/versions");
            if (!versionsDir.exists()) versionsDir.mkdirs();
            File target = new File(versionsDir, pendingVersion);
            File staging = new File(versionsDir, pendingVersion + ".staging");
            deleteRecursive(staging);
            unzip(tmpZip, staging);
            // 必需文件检查，防止坏包切过去白屏
            if (!new File(staging, "index.html").exists() || !new File(staging, "src/main.js").exists()) {
                deleteRecursive(staging);
                return err("更新包内容不完整（缺少 index.html 或 src/main.js）");
            }
            deleteRecursive(target);
            if (!staging.renameTo(target)) return err("无法切换到新版本目录");
            // 记录当前版本
            File cur = new File(activity.getFilesDir(), "web/current");
            FileOutputStream fo = new FileOutputStream(cur);
            fo.write(pendingVersion.getBytes("UTF-8"));
            fo.close();
            tmpZip.delete();
            tmpZip = null;
            // 清理旧版本目录（保留当前版本与 bundled）
            File[] olds = versionsDir.listFiles();
            if (olds != null) {
                for (int i = 0; i < olds.length; i++) {
                    if (!olds[i].getName().equals(pendingVersion)) deleteRecursive(olds[i]);
                }
            }
            return "{\"ok\":true}";
        } catch (Exception e) {
            return err("安装失败: " + e.getMessage());
        }
    }

    @JavascriptInterface
    public void restart() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.reloadGame();
            }
        });
    }

    /** 可选：网页主动查询当前资源目录（调试） */
    @JavascriptInterface
    public String currentDir() {
        return activity.currentWebDir().getAbsolutePath();
    }

    // ---------------------------------------------------------------- 工具

    private void closeTmpOut() {
        try { if (tmpOut != null) tmpOut.close(); } catch (Exception ignored) { }
        tmpOut = null;
    }

    private static String err(String msg) {
        String safe = msg == null ? "unknown" : msg.replace("\\", "\\\\").replace("\"", "\\\"");
        return "{\"ok\":false,\"error\":\"" + safe + "\"}";
    }

    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        FileInputStream in = new FileInputStream(f);
        byte[] buf = new byte[64 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        in.close();
        byte[] d = md.digest();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < d.length; i++) {
            String h = Integer.toHexString((d[i] & 0xff) + 0x100).substring(1);
            sb.append(h);
        }
        return sb.toString();
    }

    /** 解压 zip 到目录；防 zip-slip（.. 路径） */
    static void unzip(File zip, File outDir) throws Exception {
        if (!outDir.exists()) outDir.mkdirs();
        ZipInputStream zin = new ZipInputStream(new FileInputStream(zip));
        ZipEntry e;
        byte[] buf = new byte[64 * 1024];
        String base = outDir.getCanonicalPath() + File.separator;
        while ((e = zin.getNextEntry()) != null) {
            String name = e.getName();
            File out = new File(outDir, name);
            String canon = out.getCanonicalPath();
            if (!canon.startsWith(base) && !canon.equals(outDir.getCanonicalPath())) {
                throw new Exception("非法路径: " + name);
            }
            if (e.isDirectory()) {
                out.mkdirs();
            } else {
                File parent = out.getParentFile();
                if (parent != null && !parent.exists()) parent.mkdirs();
                FileOutputStream fo = new FileOutputStream(out);
                int n;
                while ((n = zin.read(buf)) > 0) fo.write(buf, 0, n);
                fo.close();
            }
            zin.closeEntry();
        }
        zin.close();
    }

    static void deleteRecursive(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] kids = f.listFiles();
            if (kids != null) for (int i = 0; i < kids.length; i++) deleteRecursive(kids[i]);
        }
        f.delete();
    }

    /**
     * 首次启动 / APK 升级后：把 assets/web.zip 解压到 filesDir/web/bundled。
     * （打包脚本把网页资源压成单个 web.zip 放进 assets，避免 Windows 下 aapt2 生成反斜杠路径条目导致 AssetManager 读不到）
     */
    static void copyBundled(android.content.Context ctx, File dest) throws Exception {
        deleteRecursive(dest);
        dest.mkdirs();
        InputStream in = ctx.getAssets().open("web.zip");
        File tmp = new File(dest.getParentFile(), "bundled.zip");
        FileOutputStream out = new FileOutputStream(tmp);
        byte[] buf = new byte[64 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        in.close();
        out.close();
        unzip(tmp, dest);
        tmp.delete();
    }
}
