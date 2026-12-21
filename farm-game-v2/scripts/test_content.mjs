// 内容平台（v2.8）测试：node scripts/test_content.mjs
// 覆盖：默认内容包校验、schema 校验规则、applyContent 运行时生效、sanitize/diff、
//       参考后端 content_server 的 GET/PUT/校验/修订备份。
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDefaultContent, applyContent, DAILY_TASKS, SIGN_IN_REWARDS, WEATHERS, SOLAR_TERMS, VILLAGE_REP, MERCHANT_STOCK, CHANGELOG, STORY, TIPS, NOTICE, GAME } from '../src/core/data.js';
const GAME_VERSION_AT_START = GAME.version;
import { validateContent, sanitizeContent, diffContent, loadContentPack, CONTENT_SCHEMA_VERSION } from '../src/core/content.js';
import { publishStatic, publishServer, publishGitHub, publishTo, PUBLISH_TARGETS } from '../admin/publishers.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');

let passed = 0;
let failed = 0;
function assert(cond, msg) {
  if (cond) passed += 1;
  else { failed += 1; console.error('  ✗ FAIL:', msg); }
}
function section(name) { console.log('\n== ' + name + ' =='); }

// ---------- 1. 默认内容包 ----------
section('默认内容包');
const def = buildDefaultContent();
const v0 = validateContent(def);
assert(v0.ok, '默认内容包通过校验');
assert(v0.errors.length === 0, '默认内容包 0 错误');
assert(def.schemaVersion === CONTENT_SCHEMA_VERSION, 'schemaVersion 匹配');
assert(def.changelog.length === CHANGELOG.length && def.changelog[0].version === CHANGELOG[0].version, 'changelog 与 data.js 一致');
assert(def.dailyTasks.length === DAILY_TASKS.length && def.dailyTasks[0].id === DAILY_TASKS[0].id, 'dailyTasks 一致');
assert(def.signInRewards.length === SIGN_IN_REWARDS.length, 'signInRewards 一致');
assert(def.weathers.sunny && def.weathers.sunny.name === WEATHERS.sunny.name, 'weathers 一致');
assert(def.solarTerms.length === SOLAR_TERMS.length, 'solarTerms 一致');
assert(def.villageRep.orderGain === VILLAGE_REP.orderGain && def.villageRep.titles.length === VILLAGE_REP.titles.length, 'villageRep 一致');
assert(def.merchantStock.length === MERCHANT_STOCK.length, 'merchantStock 一致');
assert(def.story.challenge.length === STORY.challenge.length && def.tips.length === TIPS.length, 'story/tips 一致');
assert(def.game.title === GAME.title && def.game.startCoins === GAME.startCoins, 'game 一致');
assert(existsSync(join(root, 'config/content.json')), 'config/content.json 存在');
const disk = JSON.parse(readFileSync(join(root, 'config/content.json'), 'utf8'));
assert(validateContent(disk).ok, 'config/content.json 通过校验');
assert(disk.changelog.length === def.changelog.length, 'content.json 与默认内容条目数一致');

// ---------- 2. schema 校验 ----------
section('schema 校验');
assert(!validateContent(null).ok, 'null 不通过');
assert(!validateContent([]).ok, '数组不通过');
assert(!validateContent({}).ok, '空对象不通过');
let bad = { changelog: [{ version: '', title: 'x', items: ['a'] }] };
assert(!validateContent(bad).ok, 'changelog 缺 version 报错');
bad = { changelog: [{ version: '1', title: 'x', items: [] }] };
assert(!validateContent(bad).ok, 'changelog 空 items 报错');
bad = { dailyTasks: [{ id: 'a', name: 'A', target: 0, coins: 1, xp: 1 }] };
assert(!validateContent(bad).ok, 'dailyTasks target=0 报错');
bad = { dailyTasks: [{ id: 'a', name: 'A', target: 1, coins: 1, xp: 1 }, { id: 'a', name: 'B', target: 1, coins: 1, xp: 1 }] };
assert(!validateContent(bad).ok, 'dailyTasks 重复 id 报错');
bad = { weathers: { rainy: { name: '雨', short: 'x' } } };
assert(!validateContent(bad).ok, 'weathers 缺 sunny 报错');
bad = { notice: { enabled: true, title: '', body: '' } };
assert(!validateContent(bad).ok, 'notice 开启但为空报错');
bad = { notice: { enabled: true, kind: 'weird', title: 'x', body: 'y' } };
assert(!validateContent(bad).ok, 'notice 非法 kind 报错');
bad = { game: { startCoins: -5 } };
assert(!validateContent(bad).ok, 'game 负数报错');
bad = { game: { saveKey: 'hack' }, tips: ['a'] };
const vb = validateContent(bad);
assert(vb.ok && vb.warnings.some((w) => w.path === 'game.saveKey'), 'game 不可覆盖字段只警告并忽略');
bad = { tips: ['ok'], unknownField: 1 };
const vu = validateContent(bad);
assert(vu.ok && vu.warnings.some((w) => w.path === 'unknownField'), '未知顶层字段只警告');
assert(!validateContent({ merchantStock: [{ id: 'a', name: 'A', kind: 'seed', refId: 'r', qty: 1, price: -1 }] }).ok, 'merchantStock 负价格报错');

// ---------- 3. sanitize / diff ----------
section('sanitize / diff');
const clean = sanitizeContent({ schemaVersion: 99, contentVersion: 'x', tips: ['a'], game: { title: 'T', saveKey: 'hack' }, unknown: 1 });
assert(clean.schemaVersion === CONTENT_SCHEMA_VERSION, 'sanitize 强制 schemaVersion');
assert(clean.unknown === undefined, 'sanitize 去未知字段');
assert(clean.game.saveKey === undefined && clean.game.title === 'T', 'sanitize 去 game 不可覆盖字段');
const a = { tips: ['a', 'b'], game: { title: 'A', startCoins: 1 } };
const b = { tips: ['a', 'c'], game: { title: 'A', startCoins: 2 } };
const d = diffContent(a, b);
assert(d.includes('tips') && d.includes('game.startCoins') && !d.includes('game.title'), 'diffContent 精确到叶子路径');

// ---------- 4. applyContent 运行时生效（ES live binding） ----------
section('applyContent 运行时生效');
const defSnapshot = buildDefaultContent();
applyContent({
  changelog: [{ version: '9.9.9', date: '2026-12-21', title: '测试公告', items: ['测试条目'] }],
  notice: { enabled: true, kind: 'event', title: '周末活动', body: '双倍经验', date: '2026-12-21' },
  tips: ['新提示'],
  story: { challenge: ['新故事'], cozy: ['悠闲故事'] },
  dailyTasks: [{ id: 'harvest', name: '收获 2 次', target: 2, coins: 99, xp: 9 }],
  signInRewards: [{ coins: 111 }, { coins: 222 }],
  weathers: { sunny: { id: 'sunny', name: '大晴天', short: '订单 +20%', desc: '测试' }, rainy: { id: 'rainy', name: '雨天', short: 'x', desc: 'y' }, windy: { id: 'windy', name: '微风', short: 'z', desc: 'w' } },
  solarTerms: [{ id: 't', name: '测试节气', crops: ['radish'], desc: 'd' }],
  villageRep: { orderGain: 7, deliveryGain: 4, orderBonusThreshold: 10, orderBonusRate: 0.2, titles: [{ min: 0, name: '新村民' }, { min: 5, name: '老村民' }] },
  merchantStock: [{ id: 's1', kind: 'seed', refId: 'radish', name: '测试种子', qty: 3, price: 1, base: 2, limit: 1, desc: 'd' }],
  game: { title: '测试农庄', subtitle: '测试副标题', startCoins: 777, dailyExpeditions: 5, dailyWheelSpins: 9, fishPerPondHarvest: 3 },
});
assert(CHANGELOG.length === 1 && CHANGELOG[0].version === '9.9.9', 'CHANGELOG live binding 生效');
assert(NOTICE.enabled === true && NOTICE.kind === 'event' && NOTICE.title === '周末活动', 'NOTICE 生效');
assert(TIPS.length === 1 && TIPS[0] === '新提示', 'TIPS 生效');
assert(STORY.challenge[0] === '新故事' && STORY.cozy[0] === '悠闲故事', 'STORY 生效');
assert(DAILY_TASKS.length === 1 && DAILY_TASKS[0].coins === 99, 'DAILY_TASKS 生效');
assert(SIGN_IN_REWARDS.length === 2 && SIGN_IN_REWARDS[1].coins === 222, 'SIGN_IN_REWARDS 生效');
assert(WEATHERS.sunny.name === '大晴天', 'WEATHERS 生效');
assert(SOLAR_TERMS.length === 1 && SOLAR_TERMS[0].name === '测试节气', 'SOLAR_TERMS 生效');
assert(VILLAGE_REP.orderGain === 7 && VILLAGE_REP.titles[1].name === '老村民', 'VILLAGE_REP 生效');
assert(MERCHANT_STOCK.length === 1 && MERCHANT_STOCK[0].id === 's1', 'MERCHANT_STOCK 生效');
assert(GAME.title === '测试农庄' && GAME.startCoins === 777 && GAME.version === GAME_VERSION_AT_START, 'GAME 展示字段生效，版本号不可被覆盖');
assert(GAME.saveKey === 'xiqiao_farm_save_v1', 'saveKey 不可被覆盖');
// 还原默认
applyContent(defSnapshot);
assert(GAME.title === defSnapshot.game.title && CHANGELOG.length === defSnapshot.changelog.length, '还原默认内容');

// ---------- 5. loadContentPack 降级 ----------
section('loadContentPack 降级');
const noFetch = await loadContentPack({ url: 'http://127.0.0.1:1/not-exist.json', timeoutMs: 300 });
assert(noFetch.source === 'builtin' && noFetch.content === null, '请求失败降级为 builtin');
const badUrl = await loadContentPack({ url: 'data:application/json,' + encodeURIComponent(JSON.stringify({ tips: 123 })), timeoutMs: 300 });
assert(badUrl.source === 'builtin' && String(badUrl.error).startsWith('invalid'), '校验失败降级为 builtin');
const goodUrl = await loadContentPack({ url: 'data:application/json,' + encodeURIComponent(JSON.stringify({ contentVersion: 'x', tips: ['ok'] })), timeoutMs: 300 });
assert(goodUrl.source === 'remote' && goodUrl.content.tips[0] === 'ok', '合法内容包加载成功');

// ---------- 6. 发布适配器 ----------
section('发布适配器');
assert(PUBLISH_TARGETS.length === 3, '三种发布目标');
let threw = false;
try { publishStatic({ tips: 123 }, { download: false }); } catch (e) { threw = Array.isArray(e.errors) && e.errors.length > 0; }
assert(threw, 'publishStatic 校验失败抛错');
const ps = publishStatic({ contentVersion: 'test', tips: ['a'] }, { download: false });
assert(ps.clean.schemaVersion === CONTENT_SCHEMA_VERSION && JSON.parse(ps.json).tips[0] === 'a', 'publishStatic 生成干净 JSON');

// ---------- 7. 参考后端 content_server ----------
section('参考后端 content_server');
const tmpRoot = mkdtempSync(join(tmpdir(), 'xiqiao-content-'));
mkdirSync(join(tmpRoot, 'config'), { recursive: true });
writeFileSync(join(tmpRoot, 'config/content.json'), JSON.stringify(def, null, 2), 'utf8');
const PORT = 18787;
const child = spawn(process.execPath, [join(root, 'scripts/content_server.mjs'), '--port', String(PORT), '--root', tmpRoot], { stdio: ['ignore', 'pipe', 'pipe'] });
const waitReady = async () => {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/health`);
      if (r.ok) return true;
    } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  return false;
};
try {
  assert(await waitReady(), 'content_server 启动');
  const g = await fetch(`http://127.0.0.1:${PORT}/api/content`);
  assert(g.ok && (await g.json()).changelog.length === def.changelog.length, 'GET /api/content 返回当前内容');
  const updated = { ...def, contentVersion: 'e2e-1', notice: { enabled: true, kind: 'event', title: 'E2E 活动', body: '服务端发布测试', date: '2026-12-21' } };
  const put = await fetch(`http://127.0.0.1:${PORT}/api/content`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updated) });
  const pj = await put.json();
  assert(put.ok && pj.ok && pj.content.contentVersion === 'e2e-1', 'PUT /api/content 发布成功');
  assert(pj.content.updatedAt !== def.updatedAt, '服务端写入 updatedAt');
  const onDisk = JSON.parse(readFileSync(join(tmpRoot, 'config/content.json'), 'utf8'));
  assert(onDisk.contentVersion === 'e2e-1' && onDisk.notice.title === 'E2E 活动', '内容原子写盘生效');
  const revs = await (await fetch(`http://127.0.0.1:${PORT}/api/content/revisions`)).json();
  assert(revs.ok && revs.revisions.length === 1, '旧版本已备份到 revisions');
  const badPut = await fetch(`http://127.0.0.1:${PORT}/api/content`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dailyTasks: [{ id: 'x', name: 'X', target: -1, coins: 0, xp: 0 }] }) });
  assert(badPut.status === 422, '非法内容包 PUT 返回 422');
  // 用 publisher 走一遍服务端发布
  const pub = await publishServer({ ...def, contentVersion: 'e2e-2', tips: ['publisher 测试'] }, { apiBase: `http://127.0.0.1:${PORT}` });
  assert(pub.clean.contentVersion === 'e2e-2', 'publishServer 适配器发布成功');
  // 通过 loadContentPack 读回
  const loaded = await loadContentPack({ url: `http://127.0.0.1:${PORT}/api/content`, timeoutMs: 1500 });
  assert(loaded.source === 'remote' && loaded.content.contentVersion === 'e2e-2', 'loadContentPack 能加载服务端内容');
  // ---------- 8. 玩家数据埋点（telemetry） ----------
  section('玩家数据埋点 telemetry');
  try {
    const t0 = Date.now();
    const devA = 'test-device-aaaa-1111';
    const devB = 'test-device-bbbb-2222';
    const post = async (payload) => {
      const r = await fetch(`http://127.0.0.1:${PORT}/api/telemetry`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      return { status: r.status, body: await r.json() };
    };
    const snapA = { mode: 'challenge', day: 3, level: 2, coins: 250, estatePts: 5, plots: 9, tools: ['sprinkler'], vehicles: ['trike'], stats: { harvests: 4, ordersDone: 1, fishCaught: 2, expeditions: 0, deliveries: 1, daysPlayed: 3, coinsEarned: 120 }, savedAt: t0 };
    let r = await post({ deviceId: devA, events: [{ event: 'session_start', t: t0, props: { contentSource: 'remote' } }, { event: 'game_start', t: t0 + 1, props: { mode: 'challenge' } }, { event: 'harvest', t: t0 + 2, props: { crop: 'radish', qty: 2 } }], snapshot: snapA });
    assert(r.status === 200 && r.body.ok && r.body.accepted === 3, 'POST /api/telemetry 接收事件与快照');
    r = await post({ deviceId: devA, events: [{ event: 'order_deliver', t: t0 + 3, props: { coins: 40 } }] });
    assert(r.status === 200 && r.body.ok, '同一设备再次上报');
    r = await post({ deviceId: devB, events: [{ event: 'session_start', t: t0 + 4, props: {} }, { event: 'game_start', t: t0 + 5, props: { mode: 'cozy' } }], snapshot: { mode: 'cozy', day: 1, level: 1, coins: 100, stats: { harvests: 0, ordersDone: 0, fishCaught: 0, expeditions: 0, deliveries: 0, daysPlayed: 1, coinsEarned: 0 }, savedAt: t0 + 5 } });
    assert(r.status === 200 && r.body.ok, '第二位设备上报');
    r = await post({ events: [] });
    assert(r.status === 422 && r.body.ok === false, '缺 deviceId 返回 422');
    const sum = await (await fetch(`http://127.0.0.1:${PORT}/api/telemetry/summary`)).json();
    assert(sum.ok && sum.totalDevices === 2, 'summary 统计设备数 = 2');
    assert(sum.sessions === 2, 'summary 统计会话数 = 2');
    assert(sum.byEvent.harvest === 1 && sum.byEvent.session_start === 2, 'summary 事件分布正确');
    assert(sum.funnel.find((f) => f.key === 'game_start').n === 2 && sum.funnel.find((f) => f.key === 'harvest').n === 1, 'summary 漏斗按设备去重');
    assert(sum.modeDist.challenge === 1 && sum.modeDist.cozy === 1, 'summary 模式分布正确');
    assert(Math.abs(sum.avgDay - 2) < 0.01, 'summary 平均游戏天数 = 2');
    const devs = await (await fetch(`http://127.0.0.1:${PORT}/api/telemetry/devices`)).json();
    assert(devs.ok && devs.total === 2 && devs.devices.length === 2, 'devices 返回 2 位玩家');
    const devA1 = devs.devices.find((d) => d.deviceId === devA);
    assert(devA1 && devA1.snapshot.day === 3 && devA1.eventCount === 4 && devA1.sessions === 1, '设备详情含快照与事件计数');
    const search = await (await fetch(`http://127.0.0.1:${PORT}/api/telemetry/devices?q=aaaa`)).json();
    assert(search.ok && search.total === 1 && search.devices[0].deviceId === devA, 'devices?q= 搜索生效');
    const evs = await (await fetch(`http://127.0.0.1:${PORT}/api/telemetry/events?limit=10`)).json();
    assert(evs.ok && evs.events.length === 6 && evs.events.some((e) => e.event === 'order_deliver') && evs.events[evs.events.length - 1].event === 'game_start', 'events 返回事件流');
    const evA = await (await fetch(`http://127.0.0.1:${PORT}/api/telemetry/events?deviceId=${devA}`)).json();
    assert(evA.ok && evA.events.length === 4 && evA.events.every((e) => e.deviceId === devA), 'events?deviceId= 过滤生效');
    assert(existsSync(join(tmpRoot, 'data/telemetry/devices.json')) && existsSync(join(tmpRoot, 'data/telemetry/events.jsonl')), '埋点落盘到 data/telemetry/');
    // 前端 telemetry 模块纯逻辑（无 DOM 环境：init 不崩、队列上限）
    const tel = await import('../src/core/telemetry.js');
    tel.__resetTelemetryForTest();
    const init = tel.initTelemetry({ endpoint: null });
    assert(typeof init.deviceId === 'string' && init.deviceId.length > 4, 'initTelemetry 生成匿名 deviceId');
    tel.track('unit_test_event', { a: 1, nested: { b: 2 }, long: 'x'.repeat(500) });
    assert(tel.getTelemetryState().queueLength === 1, 'track 入队');
    tel.updateSnapshot({ mode: 'challenge', day: 2, level: 3, coins: 50, stats: { harvests: 1 } });
    assert(tel.getTelemetryState().hasSnapshot === true, 'updateSnapshot 生成快照');
    const flushed = await tel.flushTelemetry(false);
    assert(flushed === false, '无 endpoint 时不发送');
    tel.__resetTelemetryForTest();
  } catch (e) {
    assert(false, 'telemetry 测试异常: ' + (e && e.message));
  }
} finally {
  child.kill();
  await new Promise((r) => setTimeout(r, 200));
  try { rmSync(tmpRoot, { recursive: true, force: true }); } catch { /* ignore */ }
}

console.log(`\n===== 内容平台测试结果: ${passed} passed, ${failed} failed =====`);
if (failed > 0) process.exit(1);
