// 溪桥小农庄 Android 壳 · 无 Gradle 一键打包脚本（aapt2 → javac → d8 → zipalign → apksigner）
// 用法：node android/build_apk.mjs [--no-copy]
// 依赖：Android SDK（build-tools 35.0.0、platforms/android-34）+ JDK（javac/keytool）
// 产物：android/dist/xiqiao-farm.apk，并复制到 farm-game-v2/download/xiqiao-farm.apk（供手机浏览器下载）
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, rmSync, cpSync, readFileSync, writeFileSync, readdirSync, statSync, copyFileSync,
} from 'node:fs';
import { dirname, resolve, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { deflateRawSync } from 'node:zlib';

// 最小 zip 写入器（只用 STORE，保证正斜杠路径；Windows 下 aapt2 -A 会把目录写成反斜杠条目，AssetManager 认不出）
function crc32(buf) {
  let c;
  const table = crc32.table || (crc32.table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      t[n] = c >>> 0;
    }
    return t;
  })());
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) crc = table[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
function makeZip(rootDir, items) {
  const entries = [];
  (function walk(dir, rel) {
    for (const n of readdirSync(dir).sort()) {
      const p = join(dir, n);
      const r = rel ? rel + '/' + n : n;
      const st = statSync(p);
      if (st.isDirectory()) walk(p, r);
      else entries.push({ name: r, data: readFileSync(p) });
    }
  })(rootDir, '');
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const e of entries) {
    const nameBuf = Buffer.from(e.name, 'utf8');
    const crc = crc32(e.data);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);        // version needed
    lh.writeUInt16LE(0x0800, 6);    // utf-8 flag
    lh.writeUInt16LE(0, 8);         // method: store
    lh.writeUInt16LE(0, 10); lh.writeUInt16LE(0x21, 12); // time/date
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(e.data.length, 18);
    lh.writeUInt32LE(e.data.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    localParts.push(lh, nameBuf, e.data);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(0, 10);
    ch.writeUInt16LE(0, 12); ch.writeUInt16LE(0x21, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(e.data.length, 20);
    ch.writeUInt32LE(e.data.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30); ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34); ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);
    offset += 30 + nameBuf.length + e.data.length;
  }
  const central = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4); eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8); eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(central.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, central, eocd]);
}

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, '..');
const WEB = resolve(REPO, 'farm-game-v2');
const ANDROID = HERE;
const BUILD = join(ANDROID, 'build');
const DIST = join(ANDROID, 'dist');
const SRC = join(ANDROID, 'app', 'src', 'main');

const SDK = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || join(process.env.LOCALAPPDATA || '', 'Android', 'Sdk');
const BT = join(SDK, 'build-tools', '35.0.0');
const PLATFORM = join(SDK, 'platforms', 'android-34', 'android.jar');
const AAPT2 = join(BT, 'aapt2.exe');
const AAPT = join(BT, 'aapt.exe');
const ZIPALIGN = join(BT, 'zipalign.exe');
const D8_BAT = join(BT, 'd8.bat');
const APKSIGNER_BAT = join(BT, 'apksigner.bat');
const JAVAC = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', 'javac.exe') : 'javac';
const KEYSTORE = join(ANDROID, 'xiqiao.keystore');
const KS_PASS = 'xiqiao123';
const KS_ALIAS = 'xiqiao';

const noCopy = process.argv.includes('--no-copy');

function fail(msg, r) {
  console.error('\n*** BUILD FAILED: ' + msg);
  if (r) {
    if (r.stdout) console.error(String(r.stdout).slice(-3000));
    if (r.stderr) console.error(String(r.stderr).slice(-3000));
  }
  process.exit(1);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', shell: false, ...opts });
  if (r.error) fail(`${cmd} spawn error: ${r.error.message}`);
  if (r.status !== 0) fail(`${cmd} exited ${r.status}`, r);
  return r;
}
function runBat(bat, args, opts = {}) {
  // .bat 必须经 cmd.exe 执行
  const r = spawnSync('cmd.exe', ['/d', '/s', '/c', `"${bat}" ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`], {
    encoding: 'utf8', shell: false, windowsVerbatimArguments: true, ...opts,
  });
  if (r.error) fail(`${bat} spawn error: ${r.error.message}`);
  if (r.status !== 0) fail(`${bat} exited ${r.status}`, r);
  return r;
}

// ---------- 版本号（取自 farm-game-v2/src/core/data.js） ----------
const dataJs = readFileSync(join(WEB, 'src', 'core', 'data.js'), 'utf8');
const vm = /version:\s*'([^']+)'/.exec(dataJs);
if (!vm) fail('无法从 data.js 读取 GAME.version');
const VERSION = vm[1];
const [maj, min, pat] = VERSION.split('.').map((x) => parseInt(x, 10) || 0);
const VERSION_CODE = maj * 10000 + min * 100 + pat;
console.log(`[0/7] version ${VERSION} (code ${VERSION_CODE})`);

if (!existsSync(AAPT2)) fail('找不到 aapt2: ' + AAPT2 + '（检查 ANDROID_HOME）');
if (!existsSync(PLATFORM)) fail('找不到 android.jar: ' + PLATFORM);
if (!existsSync(KEYSTORE)) fail('找不到 keystore: ' + KEYSTORE);

// ---------- 清理 ----------
rmSync(BUILD, { recursive: true, force: true });
mkdirSync(BUILD, { recursive: true });
mkdirSync(join(BUILD, 'gen'), { recursive: true });
mkdirSync(join(BUILD, 'classes'), { recursive: true });
mkdirSync(join(BUILD, 'dex'), { recursive: true });
mkdirSync(join(BUILD, 'assets', 'web'), { recursive: true });
mkdirSync(DIST, { recursive: true });

// ---------- 1) 暂存网页资源 → assets/web.zip（单文件，避免 Windows 下 aapt2 -A 反斜杠目录问题） ----------
const WEB_ITEMS = ['index.html', 'style.css', 'src', 'public', 'ui-kit', 'config'];
const STAGE_WEB = join(BUILD, 'webstage');
mkdirSync(STAGE_WEB, { recursive: true });
for (const item of WEB_ITEMS) {
  const from = join(WEB, item);
  if (!existsSync(from)) fail('缺少网页资源: ' + from);
  cpSync(from, join(STAGE_WEB, item), { recursive: true });
}
const webZip = makeZip(STAGE_WEB, WEB_ITEMS);
writeFileSync(join(BUILD, 'assets', 'web.zip'), webZip);
console.log(`[1/7] staged web assets: ${(webZip.length / 1024 / 1024).toFixed(2)} MB (web.zip)`);

// ---------- 2) 生成带版本号的 manifest（复制到 build 里，不改仓库源文件里的 versionCode） ----------
let manifest = readFileSync(join(SRC, 'AndroidManifest.xml'), 'utf8');
manifest = manifest
  .replace(/android:versionCode="[^"]*"/, `android:versionCode="${VERSION_CODE}"`)
  .replace(/android:versionName="[^"]*"/, `android:versionName="${VERSION}"`);
const manifestOut = join(BUILD, 'AndroidManifest.xml');
writeFileSync(manifestOut, manifest, 'utf8');

// ---------- 3) aapt2 compile + link（含 assets） ----------
console.log('[2/7] aapt2 compile + link ...');
run(AAPT2, ['compile', '--dir', join(SRC, 'res'), '-o', join(BUILD, 'res.zip')]);
run(AAPT2, [
  'link', '-o', join(BUILD, 'base.apk'),
  '-I', PLATFORM,
  '--manifest', manifestOut,
  '--java', join(BUILD, 'gen'),
  '--min-sdk-version', '26', '--target-sdk-version', '34',
  '--version-code', String(VERSION_CODE), '--version-name', VERSION,
  '-A', join(BUILD, 'assets'),
  join(BUILD, 'res.zip'),
]);

// ---------- 4) javac ----------
console.log('[3/7] javac ...');
const javaFiles = [];
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.java')) javaFiles.push(p);
  }
})(join(SRC, 'java'));
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.java')) javaFiles.push(p);
  }
})(join(BUILD, 'gen'));
run(JAVAC, ['--release', '8', '-encoding', 'UTF-8', '-classpath', PLATFORM, '-d', join(BUILD, 'classes'), ...javaFiles]);

// ---------- 5) d8 ----------
console.log('[4/7] d8 dex ...');
const classFiles = [];
(function walk(dir) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) walk(p);
    else if (n.endsWith('.class')) classFiles.push(p);
  }
})(join(BUILD, 'classes'));
// 经临时 .bat 调用 d8.bat（cmd.exe 的引号转义太容易出错）
const d8Bat = join(BUILD, 'run_d8.bat');
const d8Lines = [
  '@echo off',
  `call "${D8_BAT}" --release --min-api 26 --lib "${PLATFORM}" --output "${join(BUILD, 'dex')}" ${classFiles.map((f) => `"${f}"`).join(' ')}`,
  'exit /b %ERRORLEVEL%',
];
writeFileSync(d8Bat, d8Lines.join('\r\n'), 'ascii');
const rD8 = spawnSync('cmd.exe', ['/d', '/c', d8Bat], { encoding: 'utf8', shell: false });
if (rD8.error) fail('d8 spawn error: ' + rD8.error.message);
if (rD8.status !== 0) fail('d8 exited ' + rD8.status, rD8);
if (!existsSync(join(BUILD, 'dex', 'classes.dex'))) fail('d8 未生成 classes.dex', rD8);

// ---------- 6) 打包 classes.dex ----------
console.log('[5/7] package dex ...');
run(AAPT, ['add', join(BUILD, 'base.apk'), 'classes.dex'], { cwd: join(BUILD, 'dex') });

// ---------- 7) zipalign + 签名 ----------
console.log('[6/7] zipalign + sign ...');
run(ZIPALIGN, ['-f', '4', join(BUILD, 'base.apk'), join(BUILD, 'aligned.apk')]);
const outApk = join(DIST, 'xiqiao-farm.apk');
const signBat = join(BUILD, 'run_sign.bat');
writeFileSync(signBat, [
  '@echo off',
  `call "${APKSIGNER_BAT}" sign --ks "${KEYSTORE}" --ks-key-alias ${KS_ALIAS} --ks-pass pass:${KS_PASS} --key-pass pass:${KS_PASS} --out "${outApk}" "${join(BUILD, 'aligned.apk')}"`,
  'exit /b %ERRORLEVEL%',
].join('\r\n'), 'ascii');
const rSign = spawnSync('cmd.exe', ['/d', '/c', signBat], { encoding: 'utf8', shell: false });
if (rSign.error) fail('apksigner spawn error: ' + rSign.error.message);
if (rSign.status !== 0) fail('apksigner exited ' + rSign.status, rSign);

// 校验
const verifyBat = join(BUILD, 'run_verify.bat');
writeFileSync(verifyBat, [
  '@echo off',
  `call "${APKSIGNER_BAT}" verify --verbose "${outApk}"`,
  'exit /b %ERRORLEVEL%',
].join('\r\n'), 'ascii');
const rVerify = spawnSync('cmd.exe', ['/d', '/c', verifyBat], { encoding: 'utf8', shell: false });
if (rVerify.status !== 0) fail('apksigner verify failed', rVerify);

// 复制到 Pages 下载目录
const size = statSync(outApk).size;
const sha = createHash('sha256').update(readFileSync(outApk)).digest('hex');
console.log(`[7/7] OK → ${outApk} (${(size / 1024 / 1024).toFixed(2)} MB, sha256 ${sha.slice(0, 16)}…)`);
if (!noCopy) {
  const dl = join(WEB, 'download');
  mkdirSync(dl, { recursive: true });
  copyFileSync(outApk, join(dl, 'xiqiao-farm.apk'));
  writeFileSync(join(dl, 'version.txt'), `${VERSION}\n`, 'utf8');
  console.log(`      copied → farm-game-v2/download/xiqiao-farm.apk`);
}
console.log(JSON.stringify({ version: VERSION, versionCode: VERSION_CODE, size, sha256: sha }));
