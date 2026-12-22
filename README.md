# 溪桥小农庄 · Xiqiao Farm

> 🎮 在线试玩（GitHub Pages）：https://maxkim321.github.io/xiqiao-farm/

> 一个跑在浏览器里的 **2.5D 可操控农场经营小游戏原型**：回村承包农场、种田养鱼、开小货车去镇上送货、跟行商与黑市打交道、亲自上后山挥锄打怪，再把小农庄做成五星合作社。
>
> **原生 Canvas 2D + 原生 ES Modules，零依赖、零构建、零外部美术/音频资源**（像素画、UI、音效、BGM 全部由代码生成）。
> 目标平台是微信小游戏（当前为浏览器可玩原型，尚未接 `wx.*` 适配层）。

![version](https://img.shields.io/badge/version-2.7.0-2f6b4f)
![license](https://img.shields.io/badge/license-MIT-blue)
![dependencies](https://img.shields.io/badge/dependencies-0-success)
![tests](https://img.shields.io/badge/tests-392%20assertions%20passed-2f6b4f)
![tech](https://img.shields.io/badge/JavaScript-ES%20Modules%20%2B%20Canvas%202D-f7df1e?logo=javascript&logoColor=black)
![deploy](https://github.com/Maxkim321/xiqiao-farm/actions/workflows/deploy.yml/badge.svg)
![ci](https://github.com/Maxkim321/xiqiao-farm/actions/workflows/ci.yml/badge.svg)

<p align="center">
  <img src="docs/screenshots/01-title.png" width="30%" alt="标题页" />
  <img src="docs/screenshots/02-village.png" width="30%" alt="可操控的 3/4 斜俯视村庄" />
  <img src="docs/screenshots/07-drive.png" width="30%" alt="出村送货：伪 3D 公路驾驶" />
</p>

---

## 目录

- [项目简介](#项目简介)
- [游戏截图](#游戏截图)
- [核心玩法](#核心玩法)
- [操作方式](#操作方式)
- [快速开始](#快速开始)
- [技术架构](#技术架构)
- [工程化与可延展性](#工程化与可延展性)
- [概率与数值验证](#概率与数值验证)
- [版本演进与设计文档](#版本演进与设计文档)
- [合规声明](#合规声明)
- [目录结构](#目录结构)
- [已知限制与 Roadmap](#已知限制与-roadmap)
- [License 与致谢](#license-与致谢)

---

## 项目简介

「溪桥小农庄」是一个从「种田 + 还贷」出发、逐步长出来的休闲经营小游戏。爷爷留下 6 块田、一口鱼塘和一张 **3000 金币的创业贷**（第 7/14/21 天分三期还 500/1000/1500）；还清之后不是结束，而是**长期经营的开始**：开垦南坡新田、买农机、换货车、冲五星庄园评级。

它同时也是一个**个人独立完成、从调研 → 设计 → 实现 → 数值验证 → 试玩反馈迭代**的完整项目：仓库里保留了最初的设计调研文档、迭代至今的代码（v1 原型 → v2.9）和一套包含 394 项断言、不依赖浏览器的核心逻辑测试 + 数值模拟器。

**为了面试/展示，这个项目最值得聊的几点：**

- **不借助任何游戏引擎**，用原生 Canvas 2D 手写了 2.5D 可操控世界：44×48 瓦片地图（过木桥可出村到河对岸野集）、8×8 分块预渲染、按落脚点 Y 排序、碰撞网格、A* 点地寻路、摇杆 + 点地寻路 + 互动键三套输入。
- **伪 3D 公路驾驶小游戏**（Super Scaler 思路）：自己推导投影、弯道、路旁景物、障碍碰撞、到站卸货与结算。
- **有深度的钓鱼与种田系统**：2.5D 岸钓场景；抛竿蓄力/水深/饵料 → 多段假口与真口 → 提竿窗口 → 绿带收线（v2.6 取消每日次数限制）；河边地笼、黑市电鱼实操小游戏（走位 + 通电 + 泄放负荷 + 躲急流）；稻鱼共生、轮作、节气、加工、送货、村誉。
- **概率透明、可验证的棋牌室**（仅内部体验）：21 点、骰宝、押庄闲全部按主流规则与公开概率实现，测试里用 4–6 万局模拟校验 RTP。
- **程序化 WebAudio**：无音频文件，纯代码合成音效与 4 首循环 BGM，按村庄 / 棋牌室 / 公路驾驶场景自动交叉淡入淡出。
- **有生命力的村庄与 NPC**：行商老赵每天换落脚点卖特供、流动棋牌车每 3 天来一次摆「鱼群转盘」、住在村外野集的灰帽商人黑市（过木桥往南：高价收货 / 尖货 / 黑市借贷 / 军火）；借了黑贷不还，讨债人会真的在到期日堵在农田口，逾期后每晚上门抢金币、踩田、扣村誉。
- **后山双模式**：可以「亲自上山」——摇杆走位、按住挥锄、朝摇杆方向翻滚闪避（无敌帧 + 残影）连打 3 只（通关金币/经验 +10%）；也可以「快速远征」自动回合，几秒出结果。
- **黑市军火与村口枪战（v2.3）**：黑市卖三把枪和三档子弹；讨债人上门时可以「拔枪硬刚」进入黄昏掩体射击小游戏——点露头的敌人开枪、在敌人抬手红圈/瞄准线时点「躲避」、打空弹匣自动换弹；赢了欠款减半 + 宽限 2 天，输了被抢 10% 金币。
- **能真正出村的地图（v2.4）**：世界扩到 44×48 格，出村口牌坊过木桥就是河对岸的「村外野集」（木牌、河鲜摊、乌篷船、黑市摊位）；来客留在村里，黑市搬到村外，河水不可涉水、只能走木桥。
- **手机操作与钓鱼入口修复（v2.5）**：修复鱼塘交互点缺失导致钓鱼无法触发的问题（木栈道出现「点 鱼塘」）；去掉所有「按 A」提示，气泡与右下互动键统一用可点的「点」标记；移动改为王者荣耀式**跟随手指摇杆**（移动区任意位置按下出现摇杆、360° 拖动走位），设置里可选 跟随手指 / 固定摇杆、按键大小（小/标准/大）、左右镜像布局，村庄与后山实操通用。
- **钓鱼大改 · 河边地笼 · 黑市电鱼 · 游戏公告（v2.6）**：取消每日钓鱼次数限制（只消耗饵料）；钓鱼升级为 **2.5D 岸钓视角**（农夫背影、木栈道、透视水面、夕阳倒影），每条鱼真口前有 1–3 次假口轻点/假晃，真口浮标猛沉 + 水花 + 感叹号；河边新增 3 处**地笼**（空笼 / 蚯蚓 / 玉米 / 虾米，下网后睡一觉次日收网）；黑市新增违禁**电鱼机 + 电瓶**（v2.7 重做为亲手操作的「下河电鱼」小游戏）；公告栏新增「**游戏公告**」，可看历史版本更新，旧档更新后首次进入自动弹出。
- **下河电鱼实操小游戏（v2.7）**：电鱼不再一键结算——新开全屏小游戏「下河电鱼」（限时 22 秒 / 可随时收手）：左/右走位、**按住通电**形成电场、**松手泄放「触电负荷」**；鱼在电场里电够时间才会入篓（稀有鱼更耐电）。负荷拉满 100，或**急流**（7/13/19 秒）来袭时没退回左边「安全石」，就会被河水冲走（损失 30% 金币 + 村誉 −3 + 剩余电瓶）；时间到或收手则渔获入仓。
- **工程结构清晰**：核心逻辑（`src/core/`）纯函数、无 DOM 依赖，可直接用 Node 跑测试；`data.js` 数据驱动；`core/` 按职责拆成 `actions / cards / npcs / hill / gunfight / nets / loot / ledger / state / rng`，相互不循环依赖；UI 是自研的 Canvas 弹窗/命中区/滚动框架。

---

## 游戏截图

<table>
<tr>
  <td align="center"><img src="docs/screenshots/03-farm-overview.png" width="100%" /><br/><sub><b>农田总览</b>：一键浇水 / 一键收获 / 一键播种 + 庄园评级 + 地块速览</sub></td>
  <td align="center"><img src="docs/screenshots/05-shop.png" width="100%" /><br/><sub><b>农机店</b>：自动喷灌、收割机、播种机、智能大棚、三辆车</sub></td>
  <td align="center"><img src="docs/screenshots/06-delivery.png" width="100%" /><br/><sub><b>送货站</b>：接单装车，小货车一次装 2 单</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/08-drive-result.png" width="100%" /><br/><sub><b>送货结算</b>：完好度 / 碰撞 / 车辆小费 / 零货损 / 提前到达</sub></td>
  <td align="center"><img src="docs/screenshots/04-south-field.png" width="100%" /><br/><sub><b>南坡新田</b>：Lv.8 解锁 4×2 共 8 块新地，总地块达 20 块</sub></td>
  <td align="center"><img src="docs/screenshots/14-guide.png" width="100%" /><br/><sub><b>农事手册</b>：10 条上手教程，随时可查</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/13-fishing.png" width="100%" /><br/><sub><b>溪边钓鱼</b>：选饵 → 蓄力抛竿（近/中/远水）→ 辨口 → 收线</sub></td>
  <td align="center"><img src="docs/screenshots/09-casino.png" width="100%" /><br/><sub><b>村口棋牌室</b>：21 点 / 骰宝 / 押庄闲（休闲玩法，仅游戏内金币）</sub></td>
  <td align="center"><img src="docs/screenshots/11-sicbo.png" width="100%" /><br/><sub><b>骰宝</b>：押注 → 滚骰动画 → 高亮命中区 → 结算</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/10-blackjack.png" width="100%" /><br/><sub><b>溪桥 21 点</b>：A=1/11、黑杰克 3:2、S17、发牌/翻牌动画</sub></td>
  <td align="center"><img src="docs/screenshots/12-baccarat.png" width="100%" /><br/><sub><b>押庄闲</b>：标准百家乐第三张牌规则，庄赢抽水 5%</sub></td>
  <td align="center"><img src="docs/screenshots/15-world-shop.png" width="100%" /><br/><sub><b>村道实景</b>：农机店、送货站与停着的三轮车，靠近出现带「点」标记的交互气泡</sub></td>
</tr>
</table>

<br/>

**v2.2 新增：村庄来客 / 黑市 / 后山双模式**

<table>
<tr>
  <td align="center"><img src="docs/screenshots/16-world-npcs.png" width="100%" /><br/><sub><b>村口的来客</b>：每 3 天开来的流动棋牌车（黑市已迁到村外野集）</sub></td>
  <td align="center"><img src="docs/screenshots/17-merchant.png" width="100%" /><br/><sub><b>行商老赵</b>：每天换落脚点，3 样特供每日刷新</sub></td>
  <td align="center"><img src="docs/screenshots/18-wheel.png" width="100%" /><br/><sub><b>鱼群转盘</b>：流动棋牌车专属，20 格 · 每日 5 次</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/19-blackmarket.png" width="100%" /><br/><sub><b>黑市 · 灰帽商人</b>：黑市借贷 / 每日收购 / 黑市尖货</sub></td>
  <td align="center"><img src="docs/screenshots/20-collector.png" width="100%" /><br/><sub><b>讨债人上门</b>：到期日堵在农田口，可还清 / 部分还 / 拖一天</sub></td>
  <td align="center"><img src="docs/screenshots/21-thug-night.png" width="100%" /><br/><sub><b>逾期的代价</b>：每晚上门抢金币、踩田、扣村誉，欠款越滚越多</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/22-hill-select.png" width="100%" /><br/><sub><b>后山 · 两种玩法</b>：亲自上山（实操）或快速远征（自动）</sub></td>
  <td align="center"><img src="docs/screenshots/23-hill-fight.png" width="100%" /><br/><sub><b>亲自上山</b>：摇杆走位、挥锄、闪避，连打 3 只</sub></td>
  <td align="center"><img src="docs/screenshots/24-hill-result.png" width="100%" /><br/><sub><b>实操结算</b>：亲手通关 +10% 金币与经验，中途撤退也保底</sub></td>
</tr>
</table>

<br/>

**v2.3 新增：黑市军火 / 村口枪战**

<table>
<tr>
  <td align="center"><img src="docs/screenshots/25-blackmarket-guns.png" width="100%" /><br/><sub><b>黑市 · 军火</b>：猎枪 / 左轮 / 半自动步枪 + 子弹（50 金/10 发）</sub></td>
  <td align="center"><img src="docs/screenshots/26-collector-gun.png" width="100%" /><br/><sub><b>讨债人上门</b>：有枪有子弹时多出「拔枪硬刚」</sub></td>
  <td align="center"><img src="docs/screenshots/27-gunfight-aim.png" width="100%" /><br/><sub><b>村口枪战</b>：点露头敌人开枪；红圈 + 瞄准线 = 要开枪了，点「躲避」</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/28-gunfight-win.png" width="100%" /><br/><sub><b>枪战胜利</b>：欠款减半（360 → 180）并宽限 2 天</sub></td>
  <td align="center"><img src="docs/screenshots/18-wheel.png" width="100%" /><br/><sub><b>流动棋牌车 · 鱼群转盘</b>（v2.2）</sub></td>
  <td align="center"><img src="docs/screenshots/23-hill-fight.png" width="100%" /><br/><sub><b>后山实操</b>（v2.2；按钮/提示已随 v2.4 更新）</sub></td>
</tr>
</table>

<br/>

**v2.4 新增：过桥出村 / 村外野集黑市 / 后山闪避重做**

<table>
<tr>
  <td align="center"><img src="docs/screenshots/29-outskirts-market.png" width="100%" /><br/><sub><b>村外野集</b>：过木桥往南，河鲜摊、乌篷船与灰帽商人的黑市摊位</sub></td>
  <td align="center"><img src="docs/screenshots/30-bridge-exit.png" width="100%" /><br/><sub><b>真正能出村</b>：出村口牌坊过木桥 → 野集；河水不可涉水</sub></td>
  <td align="center"><img src="docs/screenshots/31-hill-dodge.png" width="100%" /><br/><sub><b>后山手感重做</b>：闪避沿摇杆方向翻滚，带残影、无敌帧与冷却环</sub></td>
</tr>
</table>

<br/>

**v2.5 新增：鱼塘钓鱼入口 / 手机化互动提示 / 跟随手指摇杆与操作设置**

<table>
<tr>
  <td align="center"><img src="docs/screenshots/32-pond-fishing.png" width="100%" /><br/><sub><b>鱼塘交互点修复</b>：木栈道靠近出现「点 鱼塘」，点右下互动键即可进鱼塘 / 去钓鱼</sub></td>
  <td align="center"><img src="docs/screenshots/33-settings-controls.png" width="100%" /><br/><sub><b>操作设置</b>：摇杆方式（跟随手指 / 固定摇杆）、按键大小、左右镜像布局</sub></td>
  <td align="center"><img src="docs/screenshots/34-joystick-follow.png" width="100%" /><br/><sub><b>王者荣耀式动态摇杆</b>：在移动区按哪就从哪出现，朝任意方向拖动走位</sub></td>
</tr>
</table>

<br/>

**v2.6 新增：2.5D 钓鱼 / 河边地笼 / 黑市电鱼 / 游戏公告**

<table>
<tr>
  <td align="center"><img src="docs/screenshots/35-fishing-bite.png" width="100%" /><br/><sub><b>2.5D 岸钓 · 真口</b>：浮标轻点/假晃是假口，猛沉 + 水花 + 感叹号才提竿</sub></td>
  <td align="center"><img src="docs/screenshots/36-river-nets.png" width="100%" /><br/><sub><b>河边地笼</b>：3 处点位可同时下网，空笼 / 蚯蚓 / 玉米 / 虾米，次日收网</sub></td>
  <td align="center"><img src="docs/screenshots/37-river-nets-world.png" width="100%" /><br/><sub><b>河里的地笼</b>：浮标网与竹竿，有货时鱼跃 + 感叹号提示</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/38-blackmarket-electro.png" width="100%" /><br/><sub><b>黑市 · 违禁渔具</b>：电鱼机 480 金 + 电瓶 40 金/节</sub></td>
  <td align="center"><img src="docs/screenshots/39-electro-use.png" width="100%" /><br/><sub><b>河边渔具 · 电鱼入口</b>：下河电鱼进入亲手操作小游戏（v2.7 重做）</sub></td>
  <td align="center"><img src="docs/screenshots/40-changelog.png" width="100%" /><br/><sub><b>游戏公告</b>：当前版本 + v2.0–v2.7 历史更新记录，随时可查</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/41-board-announcement.png" width="100%" /><br/><sub><b>公告栏入口</b>：顶部「游戏公告」卡片，当前与历史更新一键查看</sub></td>
  <td align="center"><img src="docs/screenshots/13-fishing.png" width="100%" /><br/><sub><b>2.5D 岸钓场景</b>：农夫背影、木栈道、透视水面与夕阳；不限次数</sub></td>
  <td align="center"><img src="docs/screenshots/32-pond-fishing.png" width="100%" /><br/><sub><b>鱼塘入口</b>（v2.5）：木栈道「点 鱼塘」→ 鱼塘面板 → 去钓鱼（不限次数）</sub></td>
</tr>
</table>

<br/>

**v2.7 新增：亲手操作的「下河电鱼」小游戏**

<table>
<tr>
  <td align="center"><img src="docs/screenshots/42-electro-game.png" width="100%" /><br/><sub><b>下河电鱼</b>：左右走位、按住通电形成电场、松手泄放触电负荷；鱼电够时间才入篓</sub></td>
  <td align="center"><img src="docs/screenshots/43-electro-surge.png" width="100%" /><br/><sub><b>急流预警</b>：7/13/19 秒急流来袭，必须退回左边「安全石」，否则被河水冲走</sub></td>
  <td align="center"><img src="docs/screenshots/44-electro-result.png" width="100%" /><br/><sub><b>上岸结算</b>：时间到或点「收手」提前结算，电到的鱼直接入库</sub></td>
</tr>
<tr>
  <td align="center"><img src="docs/screenshots/45-electro-fail.png" width="100%" /><br/><sub><b>翻车</b>：负荷满 100 或没躲过急流 → 被河水冲走，掉 30% 金币 / 村誉 −3 / 剩余电瓶</sub></td>
  <td align="center"><img src="docs/screenshots/39-electro-use.png" width="100%" /><br/><sub><b>河边渔具</b>：电鱼机 · 电瓶与「下河电鱼」入口（v2.7 文案）</sub></td>
  <td align="center"><img src="docs/screenshots/38-blackmarket-electro.png" width="100%" /><br/><sub><b>黑市 · 违禁渔具</b>：电鱼机 480 金 + 电瓶 40 金/节</sub></td>
</tr>
</table>

> 截图来自 960×1708 逻辑分辨率（480×854 @2x）的浏览器实测导出；全部画面由代码绘制。

---

## 核心玩法

### 1. 可操控的溪桥村

- **3/4 斜俯视世界**：44×48 瓦片（32px），老屋、农田、鱼塘木栈道、公告栏、加工坊、送货站、农机店、信用社、棋牌室、村口牌坊、后山；出村口牌坊过木桥，往南就是河对岸的「村外野集」（木牌、河鲜摊、乌篷船、黑市摊位）。河水不可涉水，过河只能走木桥。
- **走位与互动**：左下虚拟摇杆 / 键盘 WASD·方向键 / 点击地面自动寻路；靠近目标时右下大按钮自动切换动作（播种/浇水/收获/查看/出车……），也可点带气泡的建筑自动走过去互动。
- **三轮车 / 小货车 / 冷链小卡**：靠近可上车，村内移速 112 → 188/230/260；接单后车旁/村口/送货站可「出发送货」。

### 2. 种田：不只是点一下收菜

| 机制 | 说明 |
|---|---|
| **水田限制** | 第二排 3 块水田只能种水稻 / 云稻；旱地不能种水稻。播种面板按地块过滤种子，核心逻辑也会拒绝 |
| **稻鱼共生** | 水田种着水稻（生长或成熟都算）时，鱼塘里的鱼每晚额外多长 1 天；收水田水稻 25% 额外得「稻花鱼」 |
| **轮作** | 每块地记录上茬科属（根茎/叶菜/禾谷/果菜/瓜类/浆果）；换不同科属下一茬 → 收获金币 +15%，空地与播种面板都会标出 |
| **节气** | 每 7 天春分 → 谷雨 → 小满循环，当令作物金币 +15%，HUD / 老屋 / 播种面板都有提示 |
| **浇水与天气** | 浇水当夜多长 1 天；雨天作物与鱼再 +1；晴天订单金币 +10%；微风远征金币 +25% |
| **订单 / 加工 / 送货 / 村誉** | 每日 3 个订单；加工坊做面粉/鱼干/米糕/草莓酱；送货站每日 2 张送货单，交付得金币+经验+村誉；村誉满 15 后订单 +10% |

**长期经营（v2.1 新增）**

- **田地从 6 块 → 20 块**：300 / 800 / 1800 三次扩建，第三次解锁「南坡新田」4×2 共 8 块地（Lv.8）。
- **4 件农机**（一次性买断）：`自动喷灌`（每晚自动浇水）、`小型收割机`（一键收获）、`手扶播种机`（选一种作物自动种满同类空地）、`智能大棚`（作物每晚再 +1 天）。
- **农田木牌总览**：汇总可收获/需浇水/生长中/空地，提供全部浇水、一键收获、一键播种、庄园评级和 20 格地块速览（点一下自动跑过去）。
- **3 辆车**：三轮车（初始，载 1 单）→ 小货车（载 2 单，小费 +15%，村速 230，护甲 2）→ 冷链小卡（载 3 单，小费 +30%，村速 260，护甲 3）。
- **庄园评级 1–5 星**：收获/加工/订单/远征/送货/扩建/买农机都攒庄园积分，依次升为 小农户 → 家庭农场 → 生态农庄 → 溪桥庄园 → 现代农业园 → 溪桥农业合作社，每级有一次性金币奖励。
- **等级扩到 Lv.15**，还清 3000 贷款后继续长期经营。

### 3. 出村送货：伪 3D 公路驾驶小游戏

不再是「走到牌坊按一下」，而是真的开车送：

- **多单装车**：不同车辆可装 1–3 单；每张送货单有目的地（溪桥镇口 520m / 柳湾村 900m / 青石镇 1320m，越远报酬越高），同镇合并为一站，沿路依次卸货。
- **驾驶**：按住左/右按钮（或键盘 A/D/←/→）跟着弯道走；冲出路面会减速、车身抖动。
- **障碍**：石块、路锥、过路鸡（撞了减速并消耗车辆护甲，护甲用完再撞会扣货物完好度）、水坑（只减速不伤货）。
- **结算**：`基础金币 × 完好度系数 × (1 + 车辆小费 + 零货损 10% + 提前到达最高 15%)`，零货损还额外 +1 村誉/单；超时则视为迟到送达，没有速度奖励。

### 4. 溪边钓鱼（2.5D 岸钓 · 四段式：抛 · 候 · 起 · 收）

- **不限次数（v2.6）**：取消每日 4 次限制，只要还有饵料就能一直钓；每次抛竿消耗 1 份饵料。
- **2.5D 岸钓画面（v2.6）**：农夫背影站在木栈道尽头举竿，鱼线连到按水深透视缩放的浮标；夕阳、远山、对岸芦苇、荷叶、波纹与落点提示构成伪 3D 岸钓视角。
1. **选饵**：蚯蚓饵（均衡）/ 玉米饵（草食鱼）/ 虾米饵（稀有、肉食鱼），可用作物或鱼现做。
2. **抛竿**：按住蓄力，松手决定 近岸 / 中水 / 远水；越远稀有鱼越多、收线越难。
3. **辨口（v2.6 强化）**：每条鱼在真口前必有 **1–3 次假口**——浮标轻点、轻微假晃、小涟漪与落水声；真口则浮标猛沉 + 白色水花 + 红色感叹号 + 音效，要在窗口内点「提竿！」。假口提竿会惊鱼。
4. **收线**：按住绿带上升、松开下落，罩住随机运动（稳/沉/浮/冲刺）的鱼标；进度满则钓起，全程不出绿区 → 完美收线 +4 经验。
5. **处理**：收进仓库 / 直接卖 / 加码一搏（50%×2、50%×0.5）。

### 5. 村口棋牌室（仅游戏内金币）

| 游戏 | 规则要点 | 概率 / 赔率 |
|---|---|---|
| **溪桥 21 点** | 标准牌面 A–K（A=1/11，J/Q/K=10）；庄家 S17；黑杰克 3:2；可双倍不可分牌；每次抽牌独立 | 基本策略 RTP ≈ 99%；庄家爆牌率约 28% |
| **骰宝** | 3 颗骰子；押 大 / 小 / 单 / 双（围骰通吃，1:1）或 围骰（1:33） | 大/小/单/双 48.61%，RTP 97.22%；围骰 2.78%，RTP 94.44% |
| **押庄闲** | 标准百家乐第三张牌规则（闲 0–5 补、6–7 停；庄按第三张牌表补牌）；庄赢抽水 5%；和局退注；押和 1 赔 8 | 庄 45.86% / 闲 44.62% / 和 9.52%；RTP 庄 98.9% / 闲 98.8% / 和 85.5% |

- 所有概率与回报率直接写在牌桌和规则说明里；押注保护默认开启（单注 ≤ 余额 50%）。
- 发牌、翻牌、滚骰、筹码落桌、中奖彩带/粒子和音效都由代码驱动；纸牌花色用 Canvas 路径绘制，不依赖字体符号。
- 设计动机、概率推导和外部参考见 [docs/v2重设计方案.md](docs/v2重设计方案.md)。

### 6. 村庄来客与黑市（v2.2 新增）

- **行商老赵（移动商人）**：第 2 天起每天来村里，在 公告栏旁 / 老屋前 / 加工坊旁 三个落脚点之间轮换；卖 3 样每日特供（种子 / 饵料，较市价约 8 折，有限购），库存每天刷新、按日期种子确定性生成。
- **流动棋牌车（移动棋牌室）**：每 3 天开进村口（第 3/6/9… 天），只摆一台「鱼群转盘」：20 格鱼篓（空网×2、×0.2×7、×0.5×5、×1×3、×2×2、鱼王×8×1），押 10/50/100/200，每天限转 5 次；实测 RTP 恰好 94.5%，带旋转动画、命中音效与粒子。
- **灰帽商人（黑市，常驻村外野集 · 过木桥往南）**：
  - **黑市借贷**：300 / 800 / 1500 三档，3–4 天后到期，费率 20%–30%（借 300 还 360 等）；同一时间只能有一笔。
  - **今日黑市收购**：每天 2 种货，价格 = 市价 × 1.3，每种每天最多收 5 份。
  - **黑市尖货**：45 金的「神秘种子袋」（随机草莓/南瓜/星莓/云稻/小麦种子）与 68 金的「秘制饵料包」（虾米饵×2 + 玉米饵×2）。
- **黑市军火（v2.3）**：`老式猎枪` 800 金（伤害 2 · 0.72s/发 · 弹匣 2 · 换弹 1.25s）、`左轮手枪` 1500 金（伤害 2 · 0.42s/发 · 弹匣 6）、`半自动步枪` 3500 金（伤害 3 · 0.30s/发 · 弹匣 10）；子弹 50 金 / 10 发，可堆叠。
- **讨债人（逾期闹事）**：
  - 到期日当天，讨债人会堵在农田口；点击可看欠款并选择「还清 / 先还一部分 / 今天先不还」。
  - 逾期后每晚结算：逾期费 = 本金 × 10% 并入应还；抢走现有金币的 15%（至少 20，金币不足则全拿）；村誉 −2；35% 概率踩坏一块成长中的作物（清零，需要重种）。连续逾期会继续叠加，直到还清为止。
  - 逾期当晚会有红色警示 Toast（长文本自动折行），田里出事的作物直接消失；还清后讨债人立刻从村里消失。
  - **拔枪硬刚（v2.3 枪战小游戏）**：有枪有子弹时，讨债人弹窗会多出「拔枪硬刚」按钮，进入黄昏村口的掩体射击：
    - 点露头的敌人开枪（桌面键盘 1/2/3），左轮/步枪/猎枪的伤害、射速、弹匣、换弹时间各不相同；打空弹匣自动换弹，子弹从黑市购买的数量里扣。
    - 敌人露头一段时间后会**抬手**（头顶红圈倒计时 + 感叹号 + 红色虚线瞄准线），在开火前点「躲避」（或按空格/Shift）就能躲开；被击中掉 1 颗心（共 5 颗）。
    - 到期日来 2 人（讨债人 + 1 打手）；逾期满 2 天会多来 1 个打手（共 3 人）。
    - **赢**：讨债人认栽——欠款减半（封口费），逾期清零并重新给 2 天宽限；若减到 0 直接一笔勾销。**输**：被抢走 10% 金币，欠款不变。**撤退**：只消耗已打出的子弹。

### 7. 后山：亲自上山（实操） / 快速远征（自动）

走进村西北角的后山木牌后，先选玩法（两种模式共用每日远征次数与便当）：

- **亲自上山 · 实操**（`src/core/hill.js` + `src/ui/hill.js`）：
  - 林间空地动作小游戏：WASD / 左下摇杆走位，J / 空格或右下大按钮「挥锄」（按下即出招，可按住连挥，带 0.18s 输入缓冲），K / Shift 或「闪避」翻滚。
  - **闪避重做（v2.4）**：沿摇杆/键盘方向翻滚；没推方向时自动朝远离敌人的方向翻滚（不会再原地闪进敌人怀里）；0.17s 翻滚 + 0.31s 无敌帧 + 残影，冷却 0.62s，按钮上有冷却环；翻滚穿招会弹出「闪开！」。摇杆按住时底盘跟随触点，不再与手指错位。
  - 3 只敌人依次来袭（史莱姆 / 田鼠 / 野猪 / 迷雾精灵，12% 概率第 3 只是精英野猪王）；敌人会追击、停下抬手（红圈 + 感叹号 + 前方危险区预警，前摇 0.55–0.68 秒，更好读）再出手，野猪类出手带冲撞距离（已收短）；挥锄有 140px 内前方辅助瞄准，受击有轻击退（连挥不会把敌人打飞）、无敌帧、屏震与飘字。
  - 通关（3 只全打败）金币与经验 **+10%**；中途撤退或被击倒会保留已击败敌人的战利品（与自动模式一致），掉落表共用 `src/core/loot.js`。
- **快速远征 · 自动**：保留原自动回合战斗（最多 8 回合一场），适合每天顺手刷两次。
- 两种模式的结果都进入同一个「归来」面板（`drawExpResult`），按 `manual` 标记显示「亲自上山」与 +10% 奖励。

### 8. 其他系统

- **信用社**：应急贷 / 惠农周转贷 / 创业贷，还款日结算、展期、违约（仅承包挑战）。
- **每日任务 / 签到 / 图鉴 / 天气 / 农事手册**。
- **程序化 BGM**：标题、村庄、棋牌室、公路驾驶 4 首循环曲目，按场景自动切换（后山实操沿用驾驶曲），可在设置里开关。

### 9. 河边地笼与黑市电鱼（v2.6 / v2.7 实操小游戏）

- **河边地笼（渔网）**：河边 3 处点位——河湾西岸（木桥西侧）、桥东河岸、野集河滩；走到任意点位打开「河边渔具」面板：
  - **空位下网**：选择 `空笼`（不耗饵，次日 1 条小鱼）/ `蚯蚓饵` / `玉米饵` / `虾米饵`（消耗 1 份饵料，次日 1–3 条鱼；虾米饵可招来鲈鱼、河豚、锦鲤、月光鱼）。
  - **过夜收网**：下网后当天不能收，睡一觉次日前地笼成熟；河面上的浮标网会跳鱼并冒「!」，点位气泡变「收网」，面板/提示也会提醒。收网渔获直接进仓库、解锁图鉴并加经验，地笼清空可继续下网。
- **黑市电鱼（违禁渔具，v2.7 亲手操作）**：黑市新增 `电鱼机` 480 金（一次性）+ `电瓶` 40 金/节（最多带 9 节）；在河边渔具面板点「下河电鱼」进入全屏实操小游戏：
  - **走位**：左下 `左` / `右` 按钮（或键盘 A/D/←/→）在河里左右移动对齐鱼群；**通电**：按住右下 `通电`（或空格）展开电场电鱼，松手泄放负荷。
  - **电鱼**：鱼影从上下游过（4 条水道，稀有鱼更快、更耐电）；鱼在电场里累计电够 `need` 时间（0.22–0.52s）就被电晕入篓；电场半径随负荷从 118 涨到 156px，越贪电套得越大。
  - **触电负荷**：按住通电时负荷每秒 +24，松手每秒 -22；拉满 100 → 当场触电落水翻车。
  - **急流**：第 7 / 13 / 19 秒各来一次（提前 2.4 秒红色预警）；来袭瞬间必须站在最左边「安全石」上（x ≤ 106），否则被河水冲走翻车。
  - **结算**：22 秒到或随时点右上「收手」→ 本次电到的鱼直接入仓、解锁图鉴、加经验；翻车（负荷满 / 急流冲走）→ 本次渔获作废，损失 30% 金币（至少 50）+ 村誉 −3 + 剩余电瓶全丢。

### 10. 游戏公告（v2.6）

- 公告栏顶部新增「**游戏公告**」入口，可查看当前版本与 **v2.0 / v2.1 / v2.2 / v2.3 / v2.4 / v2.5 / v2.6** 的更新历史（最新版本高亮「当前版本」）。
- 旧版本存档更新后首次进入游戏会自动弹出一次游戏公告，并把当前版本记到 `flags.seenVersion`，之后不再重复打扰；公告数据在 `data.js → CHANGELOG`，以后发版只需追加一条。

---

## 操作方式

| 操作 | 桌面端 | 手机 / 触屏 |
|---|---|---|
| 走路 | WASD / 方向键，或点击地面自动寻路 | 移动区任意位置按住拖动（跟随手指摇杆，可 360° 拖动；设置可切固定摇杆 / 大小 / 镜像），或点地面 / 田块 / 建筑自动走过去 |
| 互动 | E / 空格 / Enter，或点击气泡 / 右下绿色互动键 | 点气泡或右下绿色互动键（带「点」标记，随焦点变为 播种/浇水/收获/查看/出车…） |
| 驾驶转向 | A / D 或 ← / → | 按住底部「◀ 左」「右 ▶」 |
| 后山实操 | WASD 移动 · 按住 J / 空格 挥锄 · K / Shift 翻滚闪避 | 左半屏任意位置按住拖动（跟随手指摇杆）· 按住「挥锄」连挥 · 「闪避」朝摇杆方向翻滚 |
| 村口枪战 | 1 / 2 / 3 开枪 · 空格 / Shift 躲避 | 点露头敌人开枪 · 右下「躲避」按钮 |
| 来客 / 建筑互动 | E / 空格 / Enter，或直接点击 | 点 NPC / 建筑气泡或右下互动键自动走过去 |
| 菜单 / 关闭 | 右上 ⚙ 设置；面板右上 × 关闭 | 同左 |

逻辑分辨率 480×854（竖屏），画布以 2x 渲染（960×1708）并按窗口等比缩放，`image-rendering: pixelated` 保持像素锐利。

---

## 快速开始

环境要求：任意现代浏览器（Chrome / Edge / Safari / Firefox）；运行测试需要 Node.js 18+；字体子集化脚本需要 Python 3 + `fonttools` + `brotli`（可选，仅在修改文案后重新生成字体时需要）。

```bash
# 1. 启动 v2.7 原型（无构建、无依赖安装）
cd farm-game-v2
python -m http.server 5174
# 浏览器打开 http://127.0.0.1:5174/

# 2. 核心逻辑测试（392 项断言，固定随机种子，结果完全可复现）
node scripts/smoke_v2.mjs

# 3. 数值模拟：300 局「只种田不押注」的 21 天承包挑战
node scripts/sim.mjs

# 4. 内容管理后台 + 参考后端（编辑公告/任务/天气/货单，一键发布）
cd farm-game-v2
node scripts/content_server.mjs --port 8787
# 后台 http://127.0.0.1:8787/admin/admin.html  游戏 http://127.0.0.1:8787/
node scripts/test_content.mjs

# 5. 文案改动后重新子集化字体（需要 fonts_src/，见下）
python scripts/subset_fonts.py
```

- 存档在浏览器 `localStorage`（key: `xiqiao_farm_save_v1`）；换浏览器/清缓存会丢档。旧版本存档会自动 `migrateState` 兼容。
- 控制台调试入口：`window.__farm`（可查看 state / hits / modals 等）。
- 手机体验：桌面浏览器打开后把窗口调窄，或打开 DevTools 手机模式（建议 390×844）。
- 早期 v1 原型在 `farm-game/`，仍可独立运行（`cd farm-game && python -m http.server 5173`）。

**字体源文件**：仓库已包含子集化后的 `public/fonts/*.woff2`（约 51KB + 300KB）。若需重新子集化，请自行下载源字体放到 `farm-game-v2/fonts_src/`（该目录不入库）：

- Fusion Pixel 12px proportional zh_hans（OFL 1.1）→ `fonts_src/fusion12/fusion-pixel-12px-proportional-zh_hans.ttf.woff2`
- LXGW WenKai Regular（OFL 1.1）→ `fonts_src/LXGWWenKai-Regular.ttf`

### 线上部署（GitHub Pages + CI/CD）

- **在线试玩**：https://maxkim321.github.io/xiqiao-farm/
- **自动流程**：`git push` 到 `main` → GitHub Actions 运行 CI 测试（`node --check` 语法检查 + `smoke_v2.mjs` + `sim.mjs`）→ 测试通过后自动构建并把 `farm-game-v2/` 发布到 GitHub Pages（也支持在 Actions 页面手动触发 `workflow_dispatch`）。
- **更新生效**：GitHub Pages 的 CDN 缓存约 10 分钟；刚推送后若没看到新版，稍等片刻或按 `Ctrl+F5` 强制刷新。
- **workflow 位置**：`.github/workflows/ci.yml`、`.github/workflows/deploy.yml`（通过 Pages artifact 部署，无需 `gh-pages` 分支）。

---

## 技术架构

```
┌────────────────────────────── 浏览器 / 未来 wx.* 适配层 ──────────────────────────────┐
│  index.html + style.css（@font-face）                                                  │
│      │                                                                                 │
│  src/main.js  等字体 → 拉取内容包 config/content.json（失败回退内置默认）→ new App()      │
│      │                                                                                 │
│  src/ui/   ── 表现层（Canvas 2D / Pointer Events / WebAudio）                          │
│    app.js          主循环、标题、世界输入、HUD、弹窗栈、场景 BGM 切换                   │
│    world.js        3/4 斜俯视世界（含村外野集）：建图、分块、碰撞、A*、绘制              │
│    drive.js        出村送货伪 3D 公路驾驶（全屏弹窗 + 自己的 update/draw）               │
│    panels_core.js  引导/手册/农田总览/农机店/播种/鱼塘/订单/送货/老屋/加工/仓库/银行…    │
│    panels_play.js  棋牌室大厅 / 21 点 / 骰宝 / 押庄闲 / 钓鱼 / 远征模式选择 + 粒子特效   │
│    hill.js         ★ 后山「亲自上山」实操小游戏（走位/挥锄/闪避/3 关 + update/draw）     │
│    gunfight.js     ★ 村口枪战（黄昏掩体射击：点敌人/躲避/换弹/结算，update/draw）        │
│    npc_panels.js   ★ 行商 / 鱼群转盘 / 黑市（含军火） / 讨债人 弹窗与转盘动画             │
│    framework.js    自研 UI 框架：面板/按钮/滚动/命中区/多指/自动折行 Toast/粒子          │
│  ui-kit/          ★ 像素风 Canvas UI 组件库（tokens / 12 类组件 / 像素图标 / showcase 主题台）│
│    sprites.js      像素 ASCII 精灵与调色；audio.js WebAudio 音效 + 程序化 BGM           │
│      │  只调用纯函数动作，读写 state                                                   │
│  src/core/ ── 核心逻辑层（纯 JS，无 DOM / Canvas / wx 依赖，Node 可直接跑）              │
│    data.js        所有内容与数值配置（作物/鱼/农机/车辆/NPC/黑市/概率/等级/贷款…）        │
│    content.js     ★ v2.8 内容平台：内容包 schema 校验 / 归一化 / 差异 / 草稿 / 加载降级     │
│    state.js       newGame / 存档迁移 / 派生计算（订单、送货单、庄园评级…）               │
│    actions.js     动作：种植/一键农活/加工/送货/驾驶结算/钓鱼/棋牌/贷款/过夜…            │
│    cards.js       扑克牌、21 点手牌、百家乐发牌（第三张牌规则）、骰宝判定               │
│    npcs.js        ★ 来客排期 / 行商 / 黑市（含军火买卖） / 黑贷逾期讨债（纯逻辑）         │
│    hill.js        ★ 后山实操：生成 3 只遭遇 + 结算（与自动远征共用掉落表）              │
│    gunfight.js    ★ 枪战计划（敌人数随逾期天数变化）与结算（赢：减半+宽限；输：10%金币） │
│    loot.js        敌人掉落共享结算；ledger.js  结果约定/金币/经验/图鉴等基础工具         │
│    rng.js         hashString + mulberry32，可复现随机                                   │
└───────────────────────────────────────────────────────────────────────────────────────┘
```

### 几个实现细节

**1）3/4 斜俯视可操控世界（`world.js` + `app.js`）**

- 瓦片地图用 `Uint8Array` 存地形与阻挡；地面按 8×8 瓦片预渲染到离屏 `canvas` 分块缓存，每帧只 `drawImage` 可见块 + 1 次动态水面波光采样。
- 所有地面物体（建筑、树、玩家、车）按落脚点 `y` 排序绘制，天然得到前后遮挡；农田区域支持两套坐标（北田 3×4、南坡新田 4×2），由 `getPlotRect(plotId)` 统一换算。
- 移动碰撞按轴分离检测（`canStand(x±dx, y)`、`canStand(x, y±dy)`），点地寻路用 4 向 A*（估价用曼哈顿距离，带可走半径收缩避免卡墙）。
- 相机用帧率无关阻尼 `1 - exp(-6·dt)` 跟随，并允许越过地图北边界（`CAM_TOP = -170`）露出顶部林带。

**2）伪 3D 公路驾驶（`drive.js`）**

- 道路按 26 米分段投影：`s = (1 - d/VIEW)^1.5`，`y = horizon + (bottom - horizon)·s`，`halfW = 250·s`；远到近绘制梯形路面、红白路肩和虚线中线。
- 道路中心线 `curveAt(z) = sin(0.0042z)·0.95 + sin(0.0105z + 1.3)·0.32`；相机横向跟随玩家 `playerX`，玩家需要主动转向跟着弯道，否则路面横向漂走并判定冲出路面。
- 障碍在 `z = dist + 10` 处做跨平面碰撞检测（按横向距离与宽度），到站按里程推进；既有每帧滑行的速度恢复，也有撞后减速/水坑/出界等状态。
- 结算完全复用 `actions.js` 的 `completeDeliveryRun`，UI 只负责把 `condition / timeRatio / clean / hits` 传回去。

**3）自研 Canvas UI 框架（`framework.js`）**

- 没有 DOM 按钮：每次绘制把命中区 `addHit(id, x, y, w, h, onClick, { clip, onDown, onUp })` 注册进 `hits`；滚动容器会把 hit 的 `y` 减去滚动偏移并附带裁剪矩形 `clip`，命中测试自动忽略被裁掉的部分。
- 支持多指 Pointer Events（摇杆/驾驶按住按钮用 `pointerId` 区分）、按住（`onDown/onUp`）、滚动拖拽、滚轮、Toast、世界飘字、粒子。
- 弹窗是栈：`openModal` / `closeModal` / `replaceModal`，`app.update(dt)` 同时驱动 `_anim`、棋牌室动画（`updateCasino`）、钓鱼（`updateFishing`）、驾驶（`updateDrive`）、后山实操（`updateHill`）、村口枪战（`updateGunfight`）与来客弹窗（`updateNpcPanels`）。
- Toast 支持自动折行（最多 3 行），长提示不再溢出屏幕；HUD 提示气泡也会按宽度自动缩字号 / 省略。

**4）程序化音频（`audio.js`）**

- 音效：单个振荡器 + 包络的短音，或数组音序（胜利、升级等）。
- BGM：每首曲子是一组「和弦进行 + 低音 + 8 分音符旋律事件表」；用 `setInterval` 每 55ms 唤醒，按 `AudioContext.currentTime` 提前 0.22s 排音符；切轨时用 `GainNode` 0.12s 淡出旧轨、0.4s 淡入新轨。首次用户手势后 `AudioContext.resume()` 自动启动。
- 歌单：`title`（八音盒）、`village`（三角波拨弦 + 柔和和弦垫）、`casino`（摇摆节奏）、`drive`（138 BPM 推进低音）。

**6）NPC / 黑市与后山实操（v2.2）**

- **数据与逻辑分离**：`data.js` 定义 `NPC_DEFS`（名字/落脚点/刷新周期）、`MERCHANT_STOCK`、`BLACK_MARKET`（贷款档位、逾期费率、收购加成、尖货）、`HILL_COMBAT`（每只敌人的移速/抬手/恢复/半径）；`core/npcs.js` 只做排期、确定性特供、黑市买卖与黑贷逾期计算，不碰任何坐标或 Canvas。`ui/world.js` 的 `NPC_SPOTS` 才把 spot 名字映射成坐标，`ui/npc_panels.js` 只负责画弹窗。
- **无循环依赖的核心分层**：把 `ok/fail/addCoins/addXp/discover` 抽到 `core/ledger.js`，敌人掉落抽到 `core/loot.js`（自动远征与亲自上山共用），`actions.js` 只单向依赖它们与 `npcs.js`（过夜时调用 `processBlackLoanNight`），`hill.js` 单向依赖 `actions.js` 的便当/属性计算。
- **后山实操手感（v2.2 → v2.4 重做）**：游戏循环完全复用 `app.update(dt)`；在 `App.handleWorldDown/Move/Up` 中把 hill 弹窗的指针事件转交给 `ui/hill.js`（左半屏按下进入虚拟摇杆，其余点击走通用命中区），键盘 WASD + J/K 与触屏操作并存；挥锄用「朝向 + 距离 + 扇形点积」判定，敌人用 `chase → windup（红圈预警）→ 出手/冲撞 → recover` 状态机。v2.4 针对试玩反馈重做响应：用 `addHit` 的 `onDown/onUp` 让挥锄/闪避按下即触发（不再等 pointerup），加 0.18s 攻击缓冲与按住连挥；闪避方向改为「摇杆方向优先，否则远离敌人」，0.62s 冷却 + 残影 + 冷却环；前摇数据全部收进 `HILL_COMBAT`；击退衰减调轻以支持连段。

**7）2.5D 钓鱼 / 河边地笼 / 黑市电鱼 / 游戏公告（v2.6）**

- **钓鱼不再限次数**：`actions.beginFishingCast` 删掉每日次数判断，只校验并扣除饵料；`daily.fishCasts` 保留为统计/旧档兼容；鱼塘、钓鱼、失败/上鱼后的「再钓一杆」都不再出现次数限制文案。
- **假口与真口**：`beginFishingCast` 为每条鱼生成 1–3 个 `fake` 事件（带 strength）排在 `real` 之前；UI 在假口时让浮标轻点/假晃并播放落水声，真口时浮标猛沉、白色水花、红色感叹号与独立音效，窗口内才允许提竿。
- **2.5D 钓鱼场景**：`panels_play.js → drawFishingScene25D` 用 Canvas 2D 手绘伪 3D 透视：天空/夕阳/远山/对岸芦苇/透视水面波纹/夕阳倒影/近岸草地荷叶/近大远小的木栈道/农夫背影与弯竿/按水深映射的浮标与鱼线；所有阶段（蓄力落点、等待、假口、真口）共用同一场景函数。
- **河边地笼**：`core/nets.js`（纯逻辑，无 DOM）+ `ui/world.js → NET_SPOTS / drawRiverNet` + `panels_core.js → drawNets`；状态存在 `state.riverNets[spotId] = { setDay, readyDay, baitId }`，按 `state.day >= readyDay` 判定成熟；`app.getPois()` 动态生成 3 个 `net:<id>` 交互点（空位 / 地笼·等明早 / 收网），`advanceDay` 返回 `netsReady` 并在过夜时 Toast 提示。
- **黑市电鱼（v2.6 → v2.7 实操小游戏）**：`data.js → ELECTRO` + `core/nets.js → buyElectroMachine / buyElectroBattery / beginElectro / finishElectro`；`ui/electro.js` 全屏小游戏（22s 计时、左右走位、按住通电/松手泄放负荷、4 水道鱼群 + 电场电麻进度、3 波急流 + 安全石、翻车/收手结算面板）；`app.js` 注册 `electro` 弹窗与 BGM；`npc_panels.js` 黑市与 `panels_core.js → drawNets` 改为「进入实操」入口并写明负荷/急流规则。
- **游戏公告**：`data.js → CHANGELOG` 按版本倒序保存 v2.0–v2.6；`panels_core.js → drawChangelog` 渲染可滚动版本卡片并高亮当前版本；公告栏顶部固定入口；`newGame` 记录 `flags.seenVersion = GAME.version`，`migrateState` 不补该字段，因此旧档刷新后 `continueGame` 自动弹一次公告并记下版本。

**5）字体与视觉**

- 标题/按钮/数字用 Fusion Pixel 12px，正文用 LXGW WenKai；`scripts/subset_fonts.py` 扫描 `src/**/*.js` 与 `index.html` 中出现的全部字符（当前 1433 个），用 `fonttools` 子集化为 woff2。
- 色板、手绘纸片木框面板（3px 深棕描边 + 4px 硬阴影）、按钮、胶囊标签、血条/进度条都收敛在 `framework.js` 的 token 里，改风格只动一处。
- 所有像素精灵（作物、鱼、道具、宠物、敌人、加工品图标）在 `sprites.js` 用 ASCII 字符画 + 调色表定义；牌面花色用贝塞尔路径画。

---

## 工程化与可延展性

- **数据驱动**：`src/core/data.js` 一处维护 8 种作物、8 种鱼、4 件农机、3 辆车、4 个食谱、3 种棋牌规则、6 档庄园评级、15 级等级表、4 位来客排期、行商货单、黑市贷款/收购/尖货/军火、后山战斗参数、河边地笼/电鱼参数、游戏公告 CHANGELOG、贷款产品、天气、每日任务……改数值或加内容通常只改这一个文件。
- **纯逻辑核心可测试**：`src/core/*` 不引用 `window`/`document`/`canvas`，测试直接 `import` 后在 Node 里跑；`smoke_v2.mjs` 用固定种子接管 `Math.random`，392 项断言每次运行完全一致（约 1 秒内跑完）。
- **数值模拟器**：`scripts/sim.mjs` 用「认真种田但不碰棋牌室」的 bot 跑 300 局 21 天承包挑战，作为改数值后的回归依据。
- **操作布局集中管理（v2.5）**：`App.controlCfg() / joyBase() / interactButton() / inJoyZone()` 统一读取 `state.settings` 的 `joyMode / controlScale / mirrorControls`，村庄与后山共用同一套配置；摇杆 / 按钮的绘制与命中区由同一组几何参数生成，改大小或镜像不会漏改命中范围。
- **存档迁移**：`migrateState` 只增不删地补齐新字段（v2.0 单包裹 carry → 数组、旧送货单补目的地、牌桌状态、tools/vehicles/estate、BGM 设置、v2.2 的 merchant/blackmarket/blackloan/daily.wheelSpins、v2.3 的 guns/gunfight 统计等），老存档刷新后直接继续玩。
- **模块边界**：新增玩法 = 在 `data.js` 加配置 + 在独立 core 模块加纯函数动作 + 在新 UI 模块加 `draw/update` + 在 `app.js` 的 `drawModal/update` 注册一个 case；`drive.js`、`hill.js`、`gunfight.js`、`npcs.js + npc_panels.js` 都是按这个方式新增的，彼此不侵入原有大文件。

---

## 概率与数值验证

测试与模拟均来自 `farm-game-v2/scripts/smoke_v2.mjs`（固定种子，可复现）：

| 项目 | 理论值 / 参考 | 本项目结果 |
|---|---|---|
| 21 点（A=1/11，S17，黑杰克 3:2，不可分牌） | 基本策略 RTP ≈ 99%，庄家爆牌率 ≈ 28–29% | 4 万局基本策略模拟 RTP ≈ **100.8%**（单次模拟误差约 ±0.5%，长期贴近 99–100% 公平线） |
| 押庄闲（百家乐第三张牌规则） | 闲 44.62% / 庄 45.86% / 和 9.52% | 6 万局：闲 **44.38%** / 庄 **46.01%** / 和 **9.61%**；RTP 闲 98.8% / 庄 98.7% / 和 85.5% |
| 骰宝 大 / 小 / 单 / 双（围骰通吃） | 105/216 = 48.61%，RTP 97.22% | 穷举 216 种组合验证 105 × 4，RTP 97.22% |
| 骰宝 围骰（1:33） | 6/216 = 2.78% | RTP 94.44% |
| 远水 + 虾米饵 稀有/传说鱼占比 | 设计目标 > 25% | 400 次模拟约 33–35% |
| 鱼群转盘（流动棋牌车） | 20 格：0×2 / 0.2×7 / 0.5×5 / 1×3 / 2×2 / 8×1 | 穷举校验 RTP 恰为 **94.5%**；每日限 5 次 |
| 黑市借贷逾期 | 逾期费 10%/晚、抢 15% 金币（≥20）、村誉 −2、35% 踩田 | 单测逐日校验逾期 1/2 天、部分/全额还款与讨债人出现/离开条件 |
| 村口枪战结算 | 赢：欠款 −50% + 宽限 2 天；输：−10% 金币；撤回只耗子弹 | 单测校验 2 人/3 人计划、减半/清零/宽限/讨债人离开与返回、输赢与撤退的子弹扣减 |
| 21 天承包挑战（纯种田 bot，不押注不借贷） | 设计上应可稳定通关 | 300 局通关 **≈ 99%**（首期第 7 天偶有失手）；还清后进入长期经营 |

外部规则与概率参考：Wizard of Odds（[Blackjack 规则与策略](https://wizardofodds.com/games/blackjack/)、[Baccarat 基础](https://wizardofodds.com/games/baccarat/basics/)、[Sic Bo](https://wizardofodds.com/games/sic-bo/)）等公开资料，详细调研笔记见 `docs/v2重设计方案.md`。

---

## 版本演进与设计文档

| 版本 | 位置 | 关键词 |
|---|---|---|
| **v0.9 初版原型** | `farm-game/` | 固定农田面板、抛竿钓鱼 v1、转盘/赌马、街机式弹窗 UI、67 项测试；验证了「种田+还贷+押注」的核心循环 |
| **v2.0 重制版** | `farm-game-v2/` | 试玩反馈后整体重做：2.5D 可操控村庄、四段式钓鱼、21 点 + 五骰扑克、稻鱼共生/轮作/节气/加工/送货/村誉、字体与 UI 全面升级 |
| **v2.1** | `farm-game-v2/` | 长期经营（6→20 块地、农机店、车辆、庄园评级 Lv.15）、伪 3D 公路送货小游戏、棋牌室重做（标准 21 点/骰宝/押庄闲 + 动画特效）、一键农活、程序化 BGM、农事手册 |
| **v2.2** | `farm-game-v2/` | 村庄来客（行商老赵、流动棋牌车 + 鱼群转盘）、黑市（高价收购 / 尖货 / 黑市借贷）与讨债人逾期闹事、后山双模式（亲自上山实操 + 快速远征自动）、`ledger/loot/npcs/hill` 核心分层、Toast 自动折行 |
| **v2.3** | `farm-game-v2/` | 黑市军火（猎枪/左轮/半自动步枪 + 子弹）、讨债人「拔枪硬刚」→ 村口枪战掩体射击小游戏（抬手预警/躲避/换弹/子弹消耗；赢：欠款减半 + 宽限 2 天；输：−10% 金币）、`core/gunfight.js + ui/gunfight.js` |
| **v2.4** | `farm-game-v2/` | 世界南扩 44×48：出村口过木桥真正出村到「村外野集」，黑市/摊位/文案迁到村外，河水不可涉水；后山实操手感重做（朝摇杆方向翻滚/无方向自动远离敌人、无敌帧 + 残影 + 冷却环 +「闪开！」、按下即触发 + 输入缓冲 + 按住连挥 + 辅助瞄准、前摇/击退调校） |
| **v2.5** | `farm-game-v2/` | 修复鱼塘交互点缺失（钓鱼可正常触发，木栈道「点 鱼塘」）；去掉手机端「按 A」提示，统一「点」气泡 / 互动键；王者荣耀式跟随手指动态摇杆（移动区任意位置按下 360° 拖动）+ 设置：跟随手指 / 固定摇杆、按键大小（小 / 标准 / 大）、左右镜像布局（村庄 + 后山实操通用） |
| **v2.6** | `farm-game-v2/` | 钓鱼取消每日次数限制；2.5D 岸钓场景 + 1–3 次假口轻点/假晃 + 真口猛沉水花感叹号；河边 3 处地笼（空笼/蚯蚓/玉米/虾米，次日收网）；黑市违禁电鱼机 + 电瓶（v2.7 重做为实操小游戏）；公告栏「游戏公告」+ 版本历史 + 旧档更新自动提示 |
| **v2.11（当前）** | `farm-game-v2/` + `android/` | **启动强制更新 + 进度条**：`src/core/updater.js` 启动检查 `version.json`，APK 内有新版即全屏进度条下载 `bundle-<ver>.zip` → 校验 sha256 → 调用原生桥分块写入/解压/切换版本 → 自动重启，失败可重试，离线/超时直接进游戏；纯 Web 旧缓存自动带 `?v=` 刷新一次。**Android 壳工程 `android/`**（无 Gradle 一键打包 `node android/build_apk.mjs`）：本地 `https://appassets.androidplatform.net/assets/` 虚拟源托管资源（安全上下文可用 `crypto.subtle`）、`UpdaterBridge` 热更新桥、沉浸式全屏、切后台停音乐、外链（新版 APK 下载）交系统浏览器；`index.html` 启动画面 + `style.css` 像素风更新遮罩；`app.js` 移除旧「后台下载」toast；新增 `scripts/test_updater.mjs`（69 断言）；`?update=demo` 可看进度条演示；版本号 2.11.0 + 游戏公告 v2.11.0 |
| **v2.10** | `farm-game-v2/` | 正式版全面接入 `ui-kit` 像素风皮肤：`framework.js` 的 `panel/button/pill/progressBar/roundButton/sheet/dialog/Toast` 在像素模式下路由到 ui-kit（`?ui=classic` 可回退旧皮肤）；`hud_pixel.js` 重做标题页 / 主界面 HUD（等级圆章+日期节气天气+经验条 / 金币木牌+方形设置钮 / 纸签 / 4 个木牌快捷图标+订单角标 / 提示签）/ 焦点气泡 / 像素摇杆与互动键；农田总览、公告栏、仓库、农机店、设置、图鉴、银行、播种、鱼塘等面板细节对齐新皮肤；`main.js` 新增 `?debug=scene&scene=<面板>` 验收钩子；版本号 2.10.0 + 游戏公告 v2.10.0 |
| **v2.8** | `farm-game-v2/` | 工程架构升级：**内容平台**（`config/content.json` 内容包 + `core/content.js` 校验/加载/降级 + `data.js` live binding 热应用 + `admin/` 内容管理后台 + 三种发布适配器 static/server/GitHub + `scripts/content_server.mjs` 零依赖参考后端 + 公告栏置顶公告）；**像素 UI 组件库 `ui-kit/`**（设计令牌/换肤、面板/按钮/木牌/标签/进度条/开关/抽屉/对话框/Toast、20+ 像素图标、showcase 主题控制台、Node 测试 3421 断言）；`ui-demo/` 新像素主界面场景 Demo；CI 增加内容平台与 ui-kit 测试 |
| **v2.7** | `farm-game-v2/` | 电鱼重做为亲手操作的「下河电鱼」小游戏：左右走位、按住通电、松手泄放触电负荷（电场随负荷变大，满 100 触电落水）；鱼在电场里电够时间才入篓；7/13/19 秒急流预警须退回安全石，否则被河水冲走；限时 22 秒可随时收手，正常上岸渔获入仓 / 翻车掉 30% 金币 + 村誉 −3 + 剩余电瓶；`ui/electro.js` + `beginElectro/finishElectro` |

文档：

- [docs/悠闲农场小游戏_调研与设计文档.md](docs/悠闲农场小游戏_调研与设计文档.md)：可行性、微信小游戏发布流程与合规、UI/数值/玩法、盈利方式、外部押注游戏研究、v1 实施记录。
- [docs/v2重设计方案.md](docs/v2重设计方案.md)：v1 诊断、TapTap 2.5D 操控游戏调研、2.5D 方案对比、钓鱼与棋牌重设计、字体/UI 规格、v2.0 / v2.1 / v2.2 / v2.3 / v2.4 / v2.5 / v2.6 / v2.7 实施记录。
- [docs/内容平台架构.md](docs/内容平台架构.md)：v2.8 内容平台（内容包 schema、后台管理台、发布适配器、参考后端、部署路径与扩展方式）。
- [android/README.md](android/README.md)：v2.11 Android 壳工程（无 Gradle 构建、本地 https 虚拟源、`UpdaterBridge` 热更新协议、调试 extra）。
- [farm-game-v2/README.md](farm-game-v2/README.md)：v2.11 的详细玩法、调参入口、热更新与开发笔记。
- [docs/screenshots/](docs/screenshots/)：README 所用的全部实测截图。

---

## 合规声明

- 本仓库是**个人学习与作品集性质的原型项目**，不是真实赌博产品或资金交易平台。
- 棋牌室模块**仅使用游戏内虚拟金币**，不涉及任何真实货币充值、提现、兑换或交易；押注保护默认开启。
- 微信小游戏平台运营规范限制赌博、竞猜、老虎机、轮盘等内容：**若计划正式上架，必须下线/改造成无金币押注的挑战玩法**（设计文档第 5、10 章给出了改造方案），并补齐 `wx.*` 适配、备案与自审流程。
- 字体 Fusion Pixel 与 LXGW WenKai 均采用 SIL Open Font License 1.1，许可文件保留在 `farm-game-v2/public/fonts/`；其余代码、像素画、UI、音效与 BGM 均为本项目原创/程序化生成，代码以 MIT 协议开源。

---

## 目录结构

```
.
├─ README.md                     本文件（项目总览 / 展示）
├─ LICENSE                       MIT（字体为 OFL 1.1，见 public/fonts）
├─ docs/
│  ├─ 悠闲农场小游戏_调研与设计文档.md
│  ├─ v2重设计方案.md
│  └─ screenshots/               README 展示截图（600×1068）
├─ farm-game/                    v0.9 初版原型（保留作迭代对照）
└─ farm-game-v2/                 v2.8 主项目
   ├─ index.html / style.css
   ├─ package.json               serve / test / test:content / test:kit / sim / content:export / content:server / fonts 脚本
   ├─ public/fonts/              子集化 woff2 + OFL 许可
   ├─ config/content.json        ★ 内容包（公告/置顶公告/提示/任务/签到/天气/节气/村誉/货单/基础配置）
   ├─ admin/                     ★ 内容管理后台（admin.html / admin.js / admin.css / publishers.js）
   ├─ ui-kit/                    ★ 像素风 Canvas UI 组件库（src/ · showcase.html · test.mjs · README.md）
   ├─ ui-demo/                   像素主界面场景 Demo（不参与正式构建，不影响存档）
   ├─ src/
   │  ├─ main.js
   │  ├─ core/                   data.js · content.js · state.js · actions.js · cards.js · npcs.js · hill.js · gunfight.js · nets.js · loot.js · ledger.js · rng.js
   │  └─ ui/                     app.js · world.js · drive.js · hill.js · gunfight.js · electro.js · npc_panels.js · framework.js · sprites.js · audio.js · panels_core.js · panels_play.js
   └─ scripts/
      ├─ smoke_v2.mjs            392 项核心逻辑断言
      ├─ test_content.mjs        ★ 61 项内容平台断言（schema/live binding/降级/发布适配器/参考后端）
      ├─ content_server.mjs      ★ 零依赖参考后端（GET/PUT /api/content + 静态托管）
      ├─ export_content.mjs      ★ 从 data.js 生成默认 config/content.json
      ├─ sim.mjs                 300 局 21 天挑战模拟
      └─ subset_fonts.py         扫描源码字符并子集化字体
```

### 想改点什么？

| 想改什么 | 改哪里 |
|---|---|
| 作物价格/天数/产量/科属/解锁等级 | `farm-game-v2/src/core/data.js` → `CROPS` |
| 农机 / 车辆 / 庄园评级 | `data.js` → `TOOLS`、`VEHICLES`、`ESTATE_TIERS`；动作在 `actions.js` 的 `buyTool/buyVehicle/expandFarm` |
| 送货报酬 / 驾驶参数 | `state.js` → `generateDeliveriesFor`；`data.js` → `DESTINATIONS`、`DRIVE`；结算在 `actions.js` → `completeDeliveryRun` |
| 驾驶手感 / 关卡密度 | `src/ui/drive.js` → `ensureDrive`（障碍间距与车道）、`updateDrive`（转向/减速/碰撞）、`project`（透视） |
| 棋牌规则与赔率 | `data.js` → `BLACKJACK`、`SICBO_BETS`、`BACCARAT_BETS`；逻辑在 `actions.js` 的 `bj*/sicbo*/bacStart` 与 `cards.js` |
| 钓鱼难度与鱼种权重 | `data.js` → `FISH`、`BAITS`、`FISHING_DEPTHS`、`FISH_DIFFICULTY`；收线手感在 `panels_play.js` → `updateFishing` |
| 地图 / 建筑 / 装饰 / 新田坐标 | `src/ui/world.js` → `buildWorld()`、`getPlotRect()`（44×48 含河南岸村外野集）、`NPC_SPOTS`（村外野集/黑市站位） |
| 公告 / 提示 / 每日任务 / 签到 / 天气 / 节气 / 村誉 / 行商货单 / 基础配置 | **后台 `admin/admin.html`**（本地起 `node scripts/content_server.mjs` 后访问 `/admin/admin.html`）编辑 → 发布 `config/content.json`；字段定义见 `docs/内容平台架构.md`；后台左侧「预览与资源」还内嵌了 UI 组件库与场景 Demo |
| 字体 / 色板 / 按钮风格 | `src/ui/framework.js`（像素模式路由到 ui-kit，`?ui=classic` 回退）；主题令牌与组件见 `ui-kit/`（`ui-kit/showcase.html` 实时调色）；主界面 HUD/标题见 `src/ui/hud_pixel.js`；改文案后跑 `scripts/subset_fonts.py` |
| 背景音乐 | `src/ui/audio.js` → `TRACKS`（每首曲子是 8 分音符事件表） |
| NPC 排期 / 落脚点 / 行商货单 | `data.js` → `NPC_DEFS`、`MERCHANT_STOCK`；排期函数在 `core/npcs.js`；坐标在 `ui/world.js` → `NPC_SPOTS` |
| 黑市借贷 / 逾期惩罚 / 收购价 | `data.js` → `BLACK_MARKET`；逻辑在 `core/npcs.js` 的 `blackBorrow/blackRepay/processBlackLoanNight` |
| 钓鱼概率 / 假口 / 2.5D 场景 | `data.js` → `FISH`, `BAITS`, `FISHING_DEPTHS`, `FISH_DIFFICULTY`；假口生成 `actions.js → beginFishingCast`；场景 `panels_play.js → drawFishingScene25D` |
| 河边地笼 / 电鱼 | `data.js` → `RIVER_NETS`, `ELECTRO`（地笼点位/饵料表；电鱼时长、负荷升降、电场半径、安全石 x、急流时刻、鱼群权重/耐电时间、落水金币比例）；逻辑 `core/nets.js`；点位与水面绘制 `ui/world.js → NET_SPOTS / drawRiverNet`；面板 `panels_core.js → drawNets`、黑市 `npc_panels.js` |
| 电鱼实操小游戏 | `ui/electro.js`（`ensureElectro / updateElectro / drawElectro`：走位、通电电场、负荷、鱼群、急流、结算面板）；`core/nets.js` → `beginElectro / finishElectro`；接入 `app.js` 的 `update/drawModal/updateBgm` |
| 游戏公告 / 版本历史 | `data.js` → `CHANGELOG`；面板 `panels_core.js → drawChangelog`；入口 `panels_core.js → drawOrders`、`app.js → continueGame`（`flags.seenVersion`） |
| 后山实操手感 / 敌人节奏 | `data.js` → `HILL_COMBAT`、`ENEMIES`；`ui/hill.js` 顶部常量 `PLAYER_SPEED/DASH_SPEED/DASH_TIME/DASH_CD/ATTACK_CD/ATTACK_REACH` 与 `updateHill/tryAttack/tryDash`；结算在 `core/hill.js` |
| 手机操作布局（摇杆 / 按键） | `state.settings` 的 `joyMode/controlScale/mirrorControls`；`ui/app.js` 的 `controlCfg/joyBase/interactButton/inJoyZone/startJoy` 与 `ui/hill.js` 的 `hillLayout`；设置 UI 在 `panels_core.js → drawSettings` |
| 黑市军火 / 枪战数值与手感 | `data.js` → `GUNS`、`GUNFIGHT`（伤害/弹匣/换弹/敌人血量/抬手时间/赢输奖惩）；动作在 `npcs.js` 的 `buyGun/buyAmmo/selectGun` 与 `core/gunfight.js`；玩法在 `ui/gunfight.js` |

---

## 已知限制与 Roadmap

**已知限制**

- 目前是浏览器原型，**尚未接入微信小游戏 `wx.*` 适配层**（`wx.createCanvas`、本地存档、`wx.loadFont` 仅支持本地 TTF 等）；字体在迁移时需改用 TTF 子集。
- 人物/车辆是程序化像素图形 + 轻微起伏，没有逐帧行走/换向动画。
- 音效与 BGM 为 WebAudio 实时合成，未提供独立音频文件；不同设备音色会略有差异。
- 村庄来客目前共 4 位（行商 / 流动棋牌车 / 灰帽商人 / 讨债人），没有好感度或剧情对话；后山实操为单块空地 3 连战，没有多张地图或装备系统（v2.4 已重做闪避/按键响应/前摇节奏）；枪战为固定村口场景的掩体射击，没有多场景或换弹动作动画。
- 操作设置提供摇杆方式、三档按键大小与左右镜像，暂不支持自由拖拽摆放按钮坐标。
- 2.5D 钓鱼为 Canvas 2D 手绘透视场景（非真 3D）；河边地笼目前固定 3 个点位、没有渔网升级/损坏系统；电鱼落水为金币/村誉/电瓶惩罚，不会真的结束游戏；电鱼小游戏目前固定 22 秒 / 3 波急流，暂无难度档位。
- 暂无云存档、排行榜、社交/好友系统与内购。
- 数值由脚本模拟 + 浏览器走查验证，尚未经过大规模真人试玩调优。

**Roadmap**

- [ ] 微信小游戏适配层 + 主包体控制（当前代码与资源总计 < 1MB，远小于 4MB 主包上限）
- [ ] 作物杂交/变异、伙伴升级与自动化帮手
- [ ] NPC 好感度 / 小剧情与更多来客；后山多地图与掉落装备
- [ ] 更丰富的天气与季节事件、节日活动
- [ ] 驾驶小游戏的 OutRun 式分岔路与限时加时
- [ ] 手柄/键盘完整导航与无障碍选项
- [ ] 把核心层抽成可复用包，尝试迁移到其他 Canvas 运行时

---

## License 与致谢

- 代码与原创内容：[MIT License](LICENSE)
- 字体：[Fusion Pixel Font](https://github.com/TakWolf/fusion-pixel-font)（OFL 1.1）、[LXGW WenKai / 霞鹜文楷](https://github.com/lxgw/LxgwWenKai)（OFL 1.1）
- 感谢所有公开分享游戏设计、概率资料与开源工具的创作者。

如果这个项目对你有帮助，欢迎点个 Star ⭐；也欢迎提 Issue 交流玩法与实现。
