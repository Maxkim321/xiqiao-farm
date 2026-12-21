// 生成默认内容包 config/content.json（内容平台 v2.8）
// 运行：node scripts/export_content.mjs
// 后台管理台（admin.html）里“发布到静态文件”也是生成同样结构的 JSON。
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDefaultContent } from '../src/core/data.js';
import { validateContent } from '../src/core/content.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(root, 'config/content.json');
const content = buildDefaultContent();
content.updatedAt = new Date().toISOString();
const v = validateContent(content);
if (!v.ok) {
  console.error('默认内容包校验失败：', v.errors);
  process.exit(1);
}
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(content, null, 2) + '\n', 'utf8');
console.log('已生成', out, `(${Object.keys(content).length} 个顶层字段, ${content.changelog.length} 条公告, ${content.dailyTasks.length} 个每日任务)`);
