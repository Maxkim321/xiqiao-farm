// ---------------------------------------------------------------------------
// 内容平台（v2.8）· 内容包 schema 校验 / 归一化 / 差异 / 本地草稿 / 加载
// 零依赖、纯逻辑：浏览器与 Node 测试均可导入（localStorage 访问做了保护）。
//
// 内容包（config/content.json）与游戏代码解耦：
//   { schemaVersion, contentVersion, updatedAt, changelog, notice, tips, story,
//     dailyTasks, signInRewards, weathers, solarTerms, villageRep, merchantStock, game }
// 字段说明见 ui-kit 外的 config/content.schema.json 与 docs/内容平台架构.md
// ---------------------------------------------------------------------------

export const CONTENT_SCHEMA_VERSION = 1;
export const CONTENT_FIELDS = [
  'changelog', 'notice', 'tips', 'story', 'dailyTasks', 'signInRewards',
  'weathers', 'solarTerms', 'villageRep', 'merchantStock', 'game',
];

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isStr = (v) => typeof v === 'string' && v.trim().length > 0;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const isArr = Array.isArray;

function err(path, msg) {
  return { path, msg };
}

/** 校验内容包：返回 { ok, errors: [{path,msg}], warnings: [{path,msg}] } */
export function validateContent(data) {
  const errors = [];
  const warnings = [];
  if (!isObj(data)) {
    return { ok: false, errors: [err('', '内容包必须是一个 JSON 对象')], warnings };
  }
  if (data.schemaVersion !== undefined && data.schemaVersion !== CONTENT_SCHEMA_VERSION) {
    warnings.push(err('schemaVersion', `schemaVersion=${data.schemaVersion}，当前程序支持 ${CONTENT_SCHEMA_VERSION}`));
  }
  if (data.contentVersion !== undefined && !isStr(data.contentVersion)) {
    errors.push(err('contentVersion', 'contentVersion 必须是非空字符串'));
  }
  // 至少要有一些可识别字段
  const known = CONTENT_FIELDS.filter((k) => data[k] !== undefined);
  if (!known.length) errors.push(err('', '内容包为空：至少需要包含一个已知字段'));
  for (const k of Object.keys(data)) {
    if (!['schemaVersion', 'contentVersion', 'updatedAt', ...CONTENT_FIELDS].includes(k)) {
      warnings.push(err(k, `未知字段会被忽略`));
    }
  }

  // changelog
  if (data.changelog !== undefined) {
    if (!isArr(data.changelog) || !data.changelog.length) errors.push(err('changelog', 'changelog 必须是非空数组'));
    else data.changelog.forEach((e, i) => {
      const p = `changelog[${i}]`;
      if (!isObj(e)) return errors.push(err(p, '必须是对象'));
      if (!isStr(e.version)) errors.push(err(`${p}.version`, 'version 必填'));
      if (!isStr(e.title)) errors.push(err(`${p}.title`, 'title 必填'));
      if (!isArr(e.items) || !e.items.length) errors.push(err(`${p}.items`, 'items 必须是非空字符串数组'));
      else e.items.forEach((it, j) => { if (!isStr(it)) errors.push(err(`${p}.items[${j}]`, '条目必须是非空字符串')); });
      if (e.date !== undefined && typeof e.date !== 'string') warnings.push(err(`${p}.date`, 'date 建议为 YYYY-MM-DD 字符串'));
    });
  }
  // notice
  if (data.notice !== undefined) {
    if (!isObj(data.notice)) errors.push(err('notice', 'notice 必须是对象'));
    else {
      if (data.notice.enabled && !isStr(data.notice.body) && !isStr(data.notice.title)) {
        errors.push(err('notice', '开启 notice 时 title 或 body 至少填一个'));
      }
      if (data.notice.kind !== undefined && !['info', 'event', 'warning'].includes(data.notice.kind)) {
        errors.push(err('notice.kind', 'kind 只能是 info / event / warning'));
      }
    }
  }
  // tips
  if (data.tips !== undefined) {
    if (!isArr(data.tips)) errors.push(err('tips', 'tips 必须是字符串数组'));
    else data.tips.forEach((t, i) => { if (!isStr(t)) errors.push(err(`tips[${i}]`, '必须是非空字符串')); });
  }
  // story
  if (data.story !== undefined) {
    if (!isObj(data.story)) errors.push(err('story', 'story 必须是对象'));
    else for (const mode of ['challenge', 'cozy']) {
      if (data.story[mode] !== undefined) {
        if (!isArr(data.story[mode])) errors.push(err(`story.${mode}`, '必须是字符串数组'));
        else data.story[mode].forEach((t, i) => { if (!isStr(t)) errors.push(err(`story.${mode}[${i}]`, '必须是非空字符串')); });
      }
    }
  }
  // dailyTasks
  if (data.dailyTasks !== undefined) {
    if (!isArr(data.dailyTasks) || !data.dailyTasks.length) errors.push(err('dailyTasks', 'dailyTasks 必须是非空数组'));
    else data.dailyTasks.forEach((t, i) => {
      const p = `dailyTasks[${i}]`;
      if (!isObj(t)) return errors.push(err(p, '必须是对象'));
      if (!isStr(t.id)) errors.push(err(`${p}.id`, 'id 必填'));
      if (!isStr(t.name)) errors.push(err(`${p}.name`, 'name 必填'));
      if (!isNum(t.target) || t.target <= 0) errors.push(err(`${p}.target`, 'target 必须是正数'));
      if (!isNum(t.coins) || t.coins < 0) errors.push(err(`${p}.coins`, 'coins 必须是非负数'));
      if (!isNum(t.xp) || t.xp < 0) errors.push(err(`${p}.xp`, 'xp 必须是非负数'));
    });
    if (isArr(data.dailyTasks)) {
      const ids = data.dailyTasks.map((t) => t && t.id);
      if (new Set(ids).size !== ids.length) errors.push(err('dailyTasks', '任务 id 不能重复'));
    }
  }
  // signInRewards
  if (data.signInRewards !== undefined) {
    if (!isArr(data.signInRewards) || !data.signInRewards.length) errors.push(err('signInRewards', 'signInRewards 必须是非空数组'));
    else data.signInRewards.forEach((r, i) => {
      if (!isObj(r)) return errors.push(err(`signInRewards[${i}]`, '必须是对象'));
      if (!isNum(r.coins) || r.coins < 0) errors.push(err(`signInRewards[${i}].coins`, 'coins 必须是非负数'));
      if (r.feed !== undefined && (!isNum(r.feed) || r.feed < 0)) errors.push(err(`signInRewards[${i}].feed`, 'feed 必须是非负数'));
    });
  }
  // weathers
  if (data.weathers !== undefined) {
    if (!isObj(data.weathers) || !Object.keys(data.weathers).length) errors.push(err('weathers', 'weathers 必须是非空对象'));
    else {
      if (!data.weathers.sunny) errors.push(err('weathers.sunny', '必须包含 sunny（默认天气）'));
      for (const [id, w] of Object.entries(data.weathers)) {
        const p = `weathers.${id}`;
        if (!isObj(w)) { errors.push(err(p, '必须是对象')); continue; }
        if (!isStr(w.name)) errors.push(err(`${p}.name`, 'name 必填'));
        if (!isStr(w.short)) errors.push(err(`${p}.short`, 'short 必填'));
        if (w.desc !== undefined && typeof w.desc !== 'string') warnings.push(err(`${p}.desc`, 'desc 建议为字符串'));
      }
    }
  }
  // solarTerms
  if (data.solarTerms !== undefined) {
    if (!isArr(data.solarTerms) || !data.solarTerms.length) errors.push(err('solarTerms', 'solarTerms 必须是非空数组'));
    else data.solarTerms.forEach((t, i) => {
      const p = `solarTerms[${i}]`;
      if (!isObj(t)) return errors.push(err(p, '必须是对象'));
      if (!isStr(t.name)) errors.push(err(`${p}.name`, 'name 必填'));
      if (!isArr(t.crops)) errors.push(err(`${p}.crops`, 'crops 必须是数组'));
      if (t.desc !== undefined && typeof t.desc !== 'string') warnings.push(err(`${p}.desc`, 'desc 建议为字符串'));
    });
  }
  // villageRep
  if (data.villageRep !== undefined) {
    if (!isObj(data.villageRep)) errors.push(err('villageRep', '必须是对象'));
    else {
      for (const k of ['orderGain', 'deliveryGain', 'orderBonusThreshold']) {
        if (data.villageRep[k] !== undefined && (!isNum(data.villageRep[k]) || data.villageRep[k] < 0)) errors.push(err(`villageRep.${k}`, '必须是非负数'));
      }
      if (data.villageRep.orderBonusRate !== undefined && (!isNum(data.villageRep.orderBonusRate) || data.villageRep.orderBonusRate < 0)) {
        errors.push(err('villageRep.orderBonusRate', '必须是非负数'));
      }
      if (data.villageRep.titles !== undefined) {
        if (!isArr(data.villageRep.titles) || !data.villageRep.titles.length) errors.push(err('villageRep.titles', '必须是非空数组'));
        else data.villageRep.titles.forEach((t, i) => {
          if (!isObj(t) || !isStr(t.name) || !isNum(t.min)) errors.push(err(`villageRep.titles[${i}]`, '需要 name 与数字 min'));
        });
      }
    }
  }
  // merchantStock
  if (data.merchantStock !== undefined) {
    if (!isArr(data.merchantStock)) errors.push(err('merchantStock', '必须是数组'));
    else data.merchantStock.forEach((it, i) => {
      const p = `merchantStock[${i}]`;
      if (!isObj(it)) return errors.push(err(p, '必须是对象'));
      for (const k of ['id', 'name', 'kind', 'refId']) if (!isStr(it[k])) errors.push(err(`${p}.${k}`, `${k} 必填`));
      if (!isNum(it.price) || it.price < 0) errors.push(err(`${p}.price`, 'price 必须是非负数'));
      if (!isNum(it.qty) || it.qty <= 0) errors.push(err(`${p}.qty`, 'qty 必须是正数'));
    });
  }
  // game（只允许展示/运营类字段，代码级常量不开放）
  if (data.game !== undefined) {
    if (!isObj(data.game)) errors.push(err('game', '必须是对象'));
    else {
      for (const k of ['title', 'subtitle']) {
        if (data.game[k] !== undefined && !isStr(data.game[k])) errors.push(err(`game.${k}`, '必须是非空字符串'));
      }
      for (const k of ['startCoins', 'dailyExpeditions', 'dailyWheelSpins', 'fishPerPondHarvest']) {
        if (data.game[k] !== undefined && (!isNum(data.game[k]) || data.game[k] < 0)) errors.push(err(`game.${k}`, '必须是非负数'));
      }
      for (const k of Object.keys(data.game)) {
        if (!['title', 'subtitle', 'startCoins', 'dailyExpeditions', 'dailyWheelSpins', 'fishPerPondHarvest'].includes(k)) {
          warnings.push(err(`game.${k}`, '该字段不允许被内容包覆盖，已忽略'));
        }
      }
    }
  }
  return { ok: errors.length === 0, errors, warnings };
}

/** 归一化：去掉未知字段/不可覆盖字段，保证传给 applyContent 的对象是干净的 */
export function sanitizeContent(data) {
  if (!isObj(data)) return null;
  const out = { schemaVersion: CONTENT_SCHEMA_VERSION };
  if (isStr(data.contentVersion)) out.contentVersion = data.contentVersion;
  if (typeof data.updatedAt === 'string') out.updatedAt = data.updatedAt;
  for (const k of CONTENT_FIELDS) {
    if (data[k] !== undefined) out[k] = JSON.parse(JSON.stringify(data[k]));
  }
  if (out.game) {
    for (const k of Object.keys(out.game)) {
      if (!['title', 'subtitle', 'startCoins', 'dailyExpeditions', 'dailyWheelSpins', 'fishPerPondHarvest'].includes(k)) delete out.game[k];
    }
  }
  return out;
}

/** 递归差异（只用于后台展示“改了什么”） */
export function diffContent(a, b, prefix = '') {
  const out = [];
  const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
  for (const k of keys) {
    const p = prefix ? `${prefix}.${k}` : k;
    const va = a ? a[k] : undefined;
    const vb = b ? b[k] : undefined;
    if (isObj(va) && isObj(vb)) { out.push(...diffContent(va, vb, p)); continue; }
    if (JSON.stringify(va) !== JSON.stringify(vb)) out.push(p);
  }
  return out;
}

/** 本地草稿（后台管理台用；key 与游戏存档无关，不会影响 5174 的存档） */
export const DRAFT_KEY = 'xiqiao_admin_content_draft_v1';
export const DRAFT_META_KEY = 'xiqiao_admin_content_meta_v1';

export function loadDraft() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveDraft(content) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(content));
    return true;
  } catch { return false; }
}

export function clearDraft() {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(DRAFT_KEY);
  } catch { /* ignore */ }
}

export function loadDraftMeta() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(DRAFT_META_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch { return null; }
}

export function saveDraftMeta(meta) {
  try {
    if (typeof localStorage === 'undefined') return false;
    localStorage.setItem(DRAFT_META_KEY, JSON.stringify(meta));
    return true;
  } catch { return false; }
}

/**
 * 启动加载：拉取远程/静态内容包，失败则返回 null（调用方保留内置默认）。
 * opts: { url, timeoutMs=2500, cacheKey, onSource }
 * 只做 GET + JSON 解析 + 校验；网络异常/超时/校验失败一律降级为内置默认，不阻塞游戏启动。
 */
export async function loadContentPack(opts = {}) {
  const { url = './config/content.json', timeoutMs = 2500 } = opts;
  if (typeof fetch !== 'function') return { content: null, source: 'builtin', error: 'no fetch' };
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
  try {
    // 只对相对/HTTP URL 加时间戳绕过缓存；blob:/data: URL 原样请求（后台预览用）
    const isLocalUrl = /^(blob:|data:)/.test(url);
    const reqUrl = isLocalUrl ? url : `${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`;
    const res = await fetch(reqUrl, {
      cache: 'no-store', signal: ctrl ? ctrl.signal : undefined,
    });
    if (!res.ok) return { content: null, source: 'builtin', error: `HTTP ${res.status}` };
    const data = await res.json();
    const v = validateContent(data);
    if (!v.ok) {
      console.warn('[content] 内容包校验失败，使用内置默认：', v.errors);
      return { content: null, source: 'builtin', error: `invalid: ${v.errors.length} errors`, errors: v.errors };
    }
    return { content: sanitizeContent(data), source: 'remote' };
  } catch (e) {
    return { content: null, source: 'builtin', error: String(e && e.message || e) };
  } finally {
    if (timer) clearTimeout(timer);
  }
}
