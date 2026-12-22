# 溪桥小农庄 · Android 壳工程（v2.11）

极薄的 WebView 壳：把 `farm-game-v2/` 的网页资源打进 APK，**启动时在线检查更新、有新版强制更新并显示进度条**。
不依赖 Gradle / Android Studio，只用 Android SDK 命令行工具（aapt2 / d8 / zipalign / apksigner）+ JDK 即可打包。

## 一键打包

```bash
# 需要：ANDROID_HOME（或默认 %LOCALAPPDATA%\Android\Sdk）、JDK（javac/keytool 在 PATH 或 JAVA_HOME）
node android/build_apk.mjs
```

流程：把 `farm-game-v2/{index.html,style.css,src,public,ui-kit,config}` 打成 `assets/web.zip` → `aapt2 compile/link` → `javac --release 8` → `d8` → `zipalign` → `apksigner`。
产物：

- `android/dist/xiqiao-farm.apk`
- 同时复制到 `farm-game-v2/download/xiqiao-farm.apk`（GitHub Pages 上手机浏览器可直接下载安装）

版本号从 `farm-game-v2/src/core/data.js` 的 `GAME.version` 自动读取，`versionCode = major*10000 + minor*100 + patch`。

> 签名 keystore `android/xiqiao.keystore`（口令 `xiqiao123`）是**原型自签名**，仅用于内部试玩；保留它是为了让后续 APK 能覆盖安装。正式发布请换成自己的签名并妥善保管。

## 工作方式

### 1. 本地资源托管（`MainActivity.java`）

- WebView 加载 `https://appassets.androidplatform.net/assets/index.html`（本地虚拟域名，属于安全上下文，`crypto.subtle` 可用——热更新校验 sha256 需要）。
- `shouldInterceptRequest` 拦截该域名：从当前生效目录读文件，按扩展名给 MIME、支持 `Range`、`Cache-Control: no-cache`；其它域名（`version.json`、`bundle-*.zip`、埋点接口）走网络。
- 首次启动 / APK 升级：把 `assets/web.zip` 解压到 `filesDir/web/bundled`，清空 `filesDir/web/versions/`，`filesDir/web/current` 写 `bundled`。
- 其它：沉浸式全屏 + 刘海短边模式、竖屏锁定、`onPause/onResume` 调 `window.__farmAudioPause/__farmAudioResume` 停/续 BGM、外链交系统浏览器、网页 `console` 转发 logcat（tag `XiqiaoWeb`）。

### 2. 热更新桥（`UpdaterBridge.java`，注入为 `window.XiqiaoUpdater`）

| 方法 | 说明 |
|---|---|
| `beginBundle(version, sha256, byteLength)` | 开始接收更新包（版本号做字符白名单校验） |
| `appendBundle(base64Chunk)` | 分块追加（网页每块 384KB 原始字节的 base64，避免一次传几 MB 字符串） |
| `finishBundle()` | 校验长度与 sha256 → 解压到 `versions/<v>.staging` → 检查 `index.html`/`src/main.js` → 改名切换 → 写 `current` → 清理旧版本；返回 `{"ok":true}` 或 `{"ok":false,"error":"..."}` |
| `restart()` | 重新加载 WebView（`activeDir` 切到新版本，清缓存） |
| `currentVersion()` / `currentDir()` / `available()` / `platform()` | 调试/探测用 |

网页侧（`farm-game-v2/src/core/updater.js`）的强制更新流程：

1. 启动查 `https://maxkim321.github.io/xiqiao-farm/version.json`（`{version,bundleUrl,sha256}`，2.5s 超时，失败/离线直接进游戏）
2. `remote > GAME.version` → 全屏进度条遮罩（`src/ui/update_overlay.js`），**更新完成前不进入旧版本**
3. `fetch` 流式下载 `bundle-<ver>.zip`（进度百分比 + 已下载/总字节）
4. `crypto.subtle.digest('SHA-256')` 校验
5. 调桥接 `beginBundle → appendBundle × N → finishBundle → restart`
6. 失败显示错误 +「重试」；纯 Web 旧缓存自动 `?v=<ver>` 刷新一次；没有桥接的老 APK 提示下载新版安装包（`download/xiqiao-farm.apk`）

### 3. 调试 extra（仅首次加载生效，重启后地址干净）

```bash
adb shell am start -n com.xiqiao.farm/.MainActivity \
  --es manifest http://10.0.2.2:8799/version.json \
  --es ver 2.9.0 \
  --es update demo
```

- `manifest`：覆盖 `version.json` 地址；`ver`：模拟旧版本；`update`：透传 `?update=`（`demo` 看进度条演示）。
- 带任一 extra 时允许明文联调本地测试服务器（正常启动强制 HTTPS，`usesCleartextTraffic=false`）。

## 目录

```
android/
├─ build_apk.mjs                       # 无 Gradle 打包脚本
├─ xiqiao.keystore                     # 原型自签名
├─ app/src/main/
│  ├─ AndroidManifest.xml              # com.xiqiao.farm / 竖屏 / 无明文流量
│  ├─ java/com/xiqiao/farm/
│  │  ├─ MainActivity.java             # WebView 壳 + 资源拦截 + 版本目录切换
│  │  └─ UpdaterBridge.java            # window.XiqiaoUpdater 热更新桥 + zip 解压 + sha256
│  └─ res/
│     ├─ values/styles.xml             # 深绿主题
│     ├─ xml/network_security_config.xml
│     └─ mipmap-*/ic_launcher.png      # 由 farm-game-v2/scripts/make_icons.py 生成
├─ build/                              # 构建中间产物（不入库）
└─ dist/xiqiao-farm.apk                # 构建产物（不入库；副本在 farm-game-v2/download/）
```

## 已知限制

- 只支持 Android 8.0+（API 26+）。
- 热更新包与 APK 内置资源同结构（`index.html style.css src public ui-kit config`）；新增顶层目录时要同步 `farm-game-v2/scripts` 与 `.github/workflows/deploy.yml` 的打包清单。
- 首次安装新版 APK 需要覆盖安装同签名安装包；跨签名需卸载重装（存档在 `localStorage`，卸载会丢）。
- 模拟器端到端验证过：本地假新版 2.12.0 bundle 慢速发送 → 遮罩进度 71%（1.5 MB / 2.1 MB）→ 校验/安装/重启 → 标题页显示 v2.12.0 → 再次启动 `[update] none` 直接进游戏。
