# 服务端事件对照与特殊角色

这里按游戏语义列出接入点和本机事件。联机消息及身份验证见[服务端协议](https://github.com/patrick-0079/fmm-2027-new-year-server/blob/main/docs/protocol.md)。所有字段和回调详见 [接口手册](engine.md)。

**最小接入** 用 `api.on('pose')` 观察移动，`api.on('change')` 观察已经发生的变化，`api.handle('action')` 接管需要确认的操作。不注册时全部在本地执行。需要对时再注册 `api.clock`。不要把 `command`、`event` 或 `own` 也一并向外转发。

## 逐项核对

| 联机分支的消息或功能 | 需要服务端参与的内容 | 当前游戏接口和本机责任 |
| --- | --- | --- |
| `HEAD /api/login`、`OPTIONS`、`POST /api/login`、`GET /api/me`、`POST /api/ticket`、`GET /ws`、`hello` | 接入方负责登录、会话、入场和握手 | 等待期间调用 `const resume = api.suspendInput()`，准备好后 `resume()`。游戏不读取账号或凭据 |
| `welcome`、恢复连接 | 本人编号、首次入场标志、当前时间、成员及公开状态、仅给本人的衣橱和库存 | 接入方保留本人编号和 `first`。先校时，挂载 `useProfile`，再 `setSelf`、`setPeer` 和 `setScene`。首次提示可用 `notify` |
| `join`、`leave` | 房间成员新增与离开 | `setPeer(id, snapshot, at)`，离开时 `remove(id)`。释放座位、支架、碰撞及模型。自己不加入远端列表 |
| `rename`、`renamed`、`renameError` | 申请、占名检查、成功后通知所有人、失败只通知本人 | 接入方维护昵称表和改名面板。用 `peers()`、`readPeer(id)` 在地图定位，用 `project(id)` 画头顶名牌，用 `notify` 提示结果。改名不重建人物 |
| `pose`、连续位置样本、全量与增量位置 | 按身份转发位置、朝向、着地和蹲姿 | `on('pose')` 与 `setPose(id, pose, at)`。静止时若要保活可读 `readPose()`。增量样本中缺席不代表退出。纠正本人用 `correctPose` 或 `setSelf` |
| 原 `presence` 的座位声明和释放 | 传递谁占哪个座位、顺序和有效位置，供各端一致处理 | 申请用 `sit`，释放用 `rise`。外部可协调先后和冲突，替代座位用 `requestSeat(key)`。快照用 `seat`。详见下文 |
| `wave` 无目标 | 发送者和动作时刻 | `api.wave()` 发起招手，没有互动目标时按鼠标左键，或按 X 发起挥手，分别为 `gesture.kind = wave / swing`。已确认的道具动作自带手部动画 |
| `wave` 有目标 | 操作目标、执行者和时刻 | `interact` 与场景结果。覆盖 `bell fox apple water tree lily moon baker wish snow1 snow2 snow3`。其他玩家只演出动作，不弹本人的对话 |
| `use`、`effect` | 角色授权、数量、是否成功、燃放参数、执行时刻和持有效果 | `launch` 带 `flight`，`tend` 引用待互动的场内道具，`use` 带灯笼、拨浪鼓、签筒等道具，结果带 `carry`。限量扣减和频率由外部控制。玩家间雪球命中可用 `trace` 本地计算 |
| `dress` 申请和广播 | 校验角色、专属套装、固定部件和体型限制，确定最终造型 | 申请 `dress` 只含当前外观和可选袖章。公开结果更新其他人的模型，本人用对应的 `finish.accept`。私有衣橱名单不传给旁人 |
| `result` 和重复回执 | 仅本人收到原动作的结果、剩余库存和错误 | 接入方关联请求，`setStock` 更新数量，`finish.accept` 或 `finish.cancel` 结束一次请求。不要把回执和广播各播放一次 |
| `ping`、`pong`、`now` | 接入方估计统一时间 | `clock(() => 毫秒值)` 驱动昼夜、跨年、场景和持续效果。游戏不会发心跳 |
| `show`、`showAt` | 旧版手动预演已移除，不再请求或恢复 | 真实跨年依据统一时钟播放，`festival` 是本地阶段提示，不给每朵烟花发消息 |
| `error`、房满、会话失效、连接断开、`POST /api/logout` | 接入方决定拒绝、保留名额、重连或退出 | `notify`、`suspendInput`、`cancelPending`，离场时注销回调、`clearPeers`、还原单机。断线时不要让未确认请求变成单机成功 |

## 新增的游戏行为

| 场景 | 向外提交 | 留在本机 |
| --- | --- | --- |
| 手持和持有效果 | `held` 只含当前物品或空手。`carry` 包含 `lamp, lampStyle?, balloon, bouquet, sparkUntil`。气球的 -1 表示没有，仙女棒用到期毫秒 | 背包格子、选中下标、收藏、配方、未穿戴的衣服与自绘草稿 |
| 相机和支架 | `tripod.stand` 传递实体底座或 `null`，供他人渲染和碰撞。第三人称手持相机走 `held` | `camera` 的取景、倒计时、快门、照片与相册。支架角度只取摆放时的底座朝向 |
| 主地图、花海 | 新 `presence.visible` 只说明是否留在主地图。隐藏时释放座位和支架，停止位置广播。重现后再传新姿态 | `travel`、花海坐标、种子、营地与花海互动，花海中的随机生物与奖励 |
| 雪夜踏星 | 人物移动仍然同步。如另做排行榜，可单独观察 `challenge` 并自行校验 | 九个礼盒的起跳、落脚、计时、失误和个人成绩 |
| 雪球穿环 | 投掷走 `launch`，只有投掷者产生 `impact`。灵敏度与特效不影响共享命中 | 旁人重放飞行，不再次结算。打到另一玩家不产生场景命中、伤害或额外上报 |
| 三处相机对焦 | 对准后提交 `align`，结果里的花灯与开花状态可回填 | 相机视线、准星、对焦进度与照片 |
| 店铺、花园、钟楼、信箱 | 共享机关走 `interact`，可被飞行物击中的物件另走 `impact`。投信只分享信箱动作 | 私人阅读、贺卡正文、个人收集、图鉴、视角、设置、输入、面板、图形上下文、音量和提示 |

执行 `npm run layout` 可在 `tmp/layout.json` 读取与客户端同源的 120 个互动点、77 个座位、命中目标、三项挑战坐标、`routing`、`items`、`supplies`、`suits` 和 `badgeCount`。各 `districts[].actions[].scope` 区分 `scene`（共享）、`seat`（座位）、`wardrobe`（打开试衣页）和 `personal`（个人）。运行中用 `api.catalog()` 获取已加载主地图区域的平铺清单。新增命令必须通过 [分流表](../src/core/hooks.ts) 的类型检查，新增地图点需要通过 [全地图测试](../tests/session.test.mjs)。

## 烟花与年货

接入方式沿用 `handle('action', …)`、`on('change', …)` 和 `apply`。本节约定游戏事件的含义，传输方式与编码由宿主决定。未注册接管函数时，单机立即执行。

| 输入 | 事件 | 服务端核验和回填 |
| --- | --- | --- |
| 右键或 Q 放置、发射 | `launch` | 回填 `flight = { item, pos, velocity, yaw, seed, mount? }`。核验角色权限、库存、发起位置、方向、空间、频率和活动数量。使用已确认的落点与随机种子。 |
| 右键或 Q 挂鞭 | `launch` 带 `flight.mount` | 仅 `hangable` 能悬挂。墙为 `wall`，底面为 `ceiling`。速度为零，`pos` 是绳顶世界坐标，`yaw` 为朝向弧度。挂好后等玩家点燃。 |
| 左键或 E 照看道具 | `tend = { type, item, pos, seed }` | 用原物品 ID、原放置坐标和原种子匹配仍在场的对象，允许其他人触发。核验距离、遮挡、次数和时刻。点火只接受一次，不重复消耗物品。 |
| 提灯、拨浪鼓、签筒 | `use` | 回填 `item` 与完整 `carry`。亮灯时 `lamp = true`，省略款式表示普通提灯。同款再次使用熄灭，切换款式保持亮灯，熄灭时去掉 `lampStyle`。两件手摇道具保留原持有效果。 |
| 雪球和手持礼花命中 | `launch` 的飞行结果 | 两端按同一轨迹和场内道具解析互动，不再为同一颗弹重复提交 `tend`。场景靶标仍由发射人提交 `impact`。 |
| 零点演出 | `clock` 与本机 `festival` | 统一到毫秒时钟。83 处场景挂鞭、喷花和空中图案按[演出时间表](../src/core/new-year.ts)直接定位到相应秒数。它们不占用玩家的道具槽和库存。奶蛙只会出现在个人燃放中。 |

### 同步细节

- `api.catalog()` 和 `npm run layout` 同时提供 `lanterns`（7 款灯）、`trinkets`（2 件手摇道具）、`launchers`（9 件定向道具）、`hangable`（4 种挂鞭）、`tendables`（4 种挂鞭和 4 件互动烟花）。`supplies` 覆盖 44 种烟花与鞭炮。限制特定角色时直接使用目录中的 ID。
- `crackers, rattler, rosette, plumfire` 可以铺地或悬挂。铺地不带 `mount`，会自行点燃。参考 [hanging.ts](../src/core/hanging.ts) 核验挂点和净空，包括斜墙、底面、身体和活动碰撞。挂点距眼睛至多 4.9 米。以 [flightBounds](../src/core/flight.ts) 重建碰撞，按 [fuseLayout](../src/core/pyro.ts) 逐拍移除已燃部分。
- 一串挂鞭从收到 `tend` 的确认时刻起燃烧。接入方应按确认顺序先回填放置再回填互动。坐标使用相同世界原点，引用时保持与放置一致，客户端匹配误差小于 0.09 米。种子应为非负安全整数，不能单独作全局 ID。服务端需要拒绝重复放置、重复点火或已过期的请求。
- [tending.ts](../src/core/tending.ts) 定义互动时限和次数。奶蛙可以唱一次，醒狮可加演两次，列车和爪印各可点亮三次。星音麦克风能让奶蛙唱歌，小狐追星能直接点满爪印。织星笔按发射人分组，十秒内四个落点闭合。回填请保持同一发射人的 `PeerId`。
- 玩家道具是临时实体。角色或场景快照不携带它们。需要中途加入者看到待点燃挂鞭时，宿主应在角色就绪后补发仍有效的放置，再按时间顺序交付后续操作。普通礼花过期后不补播。客户端去重以接入方保证事件顺序和单次交付为前提。菜单动作、准星提示、粒子、纸屑和音效均留在本机。
- 未离开主地图时可触发他人放置的玩具，不要求拥有同款物品。进入花海后，道具、照看动作和位置信息由当前玩家独享。个人收集规则保持独立。

## 只注册三个回调

下面的 `observePose`、`publishChange`、`decide` 是接入方提供的普通函数。`decide` 可同步回答，也可保留 `finish` 等候外部判定。游戏只向函数传递领域数据，不创建连接，不要求任何封包方式。

```js
function bindGame(api, { observePose, publishChange, decide }) {
  const stops = [
    api.on('pose', (pose, ctx) => {
      if (pose) observePose(pose, ctx.at)
    }),
    api.on('change', (event, ctx) => publishChange(event, ctx.at)),
    api.handle('action', (intent, finish) => decide(intent, finish)),
  ]
  return () => {
    stops.forEach(stop => stop())
    api.cancelPending()
    api.clearPeers()
  }
}
```

- `decide` 返回 `true` 使用本机规则立即确认，返回 `false` 拒绝。返回 `undefined` 表示稍后调用一次 `finish.accept(result, at)` 或 `finish.cancel()`。异步投递函数如果返回的是“投递成功”，需要在外层包一层无返回值的函数，以免误判为动作已获批准。
- 广播中自己发起的动作与本人回执关联。执行结果只有一次，别人用 `api.apply(id, result, at)`。自己已生效的 `change` 不回灌，也不调用 `apply` 为自己再创建一个角色。数量由最新的本人库存副本更新。
- 初始状态、重新进入、漏掉中间动作时用 `setPeer`、`setSelf` 和 `setScene` 恢复，不补放过去的礼花。场景数组是某个分区的全部公开标记。普通座位的 `pose` 表示站起来的脚底位置。移动载具的 `pose` 表示实时乘客位置，恢复连接使用 `readResumePose()` 的安全落点。若要同时移走本人和释放座位，可用 `setSelf({ pose, seat: null })`。
- 失去同步时先 `suspendInput()` 和 `cancelPending()`。重连先确认哪些角色仍在，用 `remove` 释放已经离开者的座位。交换座位要先释放旧占用，再放新快照。整房重建可先 `clearPeers()`。当处理函数卸载时，旧的完成回调会失效。
- 只保留最新位置样本即可。连续更新用 `setPose`，跳变与首次加载才用 `setPeer`。默认远端插值 70 ms，按需调用 `setInterpolation`。晚到的发射会补算一小段时间，过期特效会跳过。`trace` 接到的 `shooter` 指明要排除的投掷者。除非自己需要做碰撞扩展，无需注册逐帧回调。

### 座位与花海

`sit` 表示申请一个具体的 `key`。如果接入方保留原有按声明先后处理的方式，可在 `handle('sit', fn)` 中保留完成函数，先处理排序更早的外部声明。若座位被占用，取消原申请。调用 `api.catalog().seats` 找同一家具的其他位置，再 `api.requestSeat(otherKey)`。申请期间走动、跳跃、改选或离开都能使旧申请失效。迟到的 `accept` 返回 `false` 时，接入方需要释放先前为本人预留的座位。

`presence.visible = false` 标记人物暂离主地图。角色仍属于房间。客户端停止公布花海位置，旧姿态、座位和主地图支架失效。恢复主地图时先传 `visible: true`，再提供最新位置。在花海保存装扮仍需经过已注册的 `dress` 处理函数，申请只含装扮，不含位置或视线。本机观察点详见 [个人事件](engine.md#本地事件)。

## 角色和道具授权

服务端决定当前账号的可穿套装、道具、数量、可解锁内容和角色标记。接入方将本人的结果转换成 [Profile](../src/core/profile.ts) 传给 `useProfile`。不依赖昵称、账号字符串、固定编号或调试开关判断权限。其他人只拿到 [Dress](../src/core/events.ts) 和当前手持物、持有效果等公开字段。

```js
import { preset } from './src/avatar-models.ts'
import { ensemble } from './src/wardrobe.ts'

// 两份示例都可以直接传给 api.useProfile。正式接入按当前账号的授权构造。
const visitor = {
  dress: { form: preset(), look: ensemble('spring'), badge: 0 },
  fixedForm: true,
  suits: ['spring'],
  parts: { hair: ['ink'] },
  items: ['snowball', 'lantern', 'sakura'],
  stock: { sakura: 8 },
  earnable: ['clip', 'crown'],
}
const special = {
  dress: { form: preset(), look: ensemble('berry'), badge: 101 },
  suits: ['berry', 'tide'],
  unlocks: ['tide', 'clip', 'crown'],
  presets: {
    tide: {
      name: '冬夜星河',
      look: { ...ensemble('tide'), hair: 'mint', pin: 'clip', crown: true },
    },
  },
  items: ['digits', 'snowball', 'lantern', 'flowers'],
  itemNames: { digits: '星河新年礼弹' },
  stock: { digits: 80 },
}
```

| 字段 | 客户端行为 |
| --- | --- |
| `dress.form`、`fixedForm` | 用 `preset()` 生成完整建模参数。固定体型会隐藏体型页。改变身体前检查脚下支撑、头顶和周围空间 |
| `dress.look`、`parts` | 用 `ensemble()` 生成完整穿搭。可以固定发型、发色、表情、瞳色、肤色、上衣、裤裙、鞋、帽、背饰、项链、挂件、腰带、袜子、发饰、花环等。各字段允许值为数组。衣服与裤裙必选 |
| `dress.badge` | 可选 0 至 767。按 12 种颜色、8 种织纹、8 枚徽记组合。与联机分支里原来的 `look` 数值对应，在袖口独立绘制。换装不能改变这项标记 |
| `suits` | 指定可使用的套装样式。控制所有服装层，包括散件、定制编辑器、预设与收藏穿戴。不提供时允许所有符合解锁条件的款式 |
| `unlocks`、`earnable` | 前者是入场即拥有的解锁，后者是允许通过游玩解锁的 `clip`、`crown`、`tide`。要通过水母合唱取得花海装，允许 `tide` 款式，加入 `earnable` 并从初始 `unlocks` 排除。可获得的锁定款有提示，永久不允许的选项隐藏 |
| `presets`、`itemNames` | 可按角色替换套装卡片的名称和完整穿搭，包括自绘纹理，也可以为既有道具指定名称。道具仍使用对应 ID 的模型、交互和物理 |
| `items` | 明确提供时只开放列表内的共享道具。空数组关闭全部共享道具。相机、任务信物、月光铃和海螺独立于此名单。省略时用单机初始道具和地图领取规则 |
| `stock` | 只限制 `supplies` 中的消耗品。数量为非负安全整数。0 表示当前用完，未指定为无限。`setStock` 整份替换，不自动扣减。仍使用旧版 11 种库存时，显式提供 `items`，避免新增烟花默认无限 |
| `collection` | 仅本人可见。省略时从零开始，详见 [个人收集](#个人收集) |

普通角色与特殊角色的数量差异直接由 `stock` 表示。旧分支将特殊角色的配额放大十倍，客户端无需知道倍数。`api.useProfile` 只允许在主地图挂载一份配置。非法配置、重入或体型放不下时会抛出错误。调用返回的函数还原单机角色、库存、信物和出发点。切换会清理旧试穿草稿、相机支架、飞行物和未完成申请。

### 纪念烟花

`fable` 把藏品编号、中心坐标、朝向和大小交给房间确认。对应藏品已保存在该玩家档案中且处于室外时，可与附近玩家分享烟花。室内微缩版、书中、海底、花海和个人召唤的星鲸巡游只在当前设备绘制。多人零点巡游与公共灯光按统一时钟演出。

## 个人背包

通过 `useProfile` 挂载自己的 `pack`，或在挂载期间调用 `arrangePack(layout)`。用 `readPack()` 读取当前布局副本。布局为 `{ slots, selected }`，共 99 格，前 9 格是快捷栏，选中下标为 0–8，空格写作 `null`。只排列角色已经拥有的物品。旧档缺少该字段时，游园册中已解锁的藏品、玩具、立体书和巡游按记录补齐。重复项或非法布局不会替换当前背包。

`inventory` 通知只表示本人的背包或衣橱有变化。仅把变化后的布局交给本人的保存接口，等待收集确认后再提交，不把布局加进 `readSelf()`、远端角色或公共特效。换号时丢弃未确认的布局，断线重连仅在身份和存档代次均匹配时恢复。

## 个人收集

**一件信物在每个角色的世界里各有一份。** 同一角色不论按多少次互动键，第一次拾取才记入进度。其他人仍能在原处看到、拾取自己的那一份。服务端只需保存每个人已完成的项目。房间的公共场景状态、占位表、可见角色资料、地图资源包和随机种子均不保存拾取结果。

### 客户端已实现

| 进度分类 | 可收集内容 | 重复、解锁和恢复规则 |
| --- | --- | --- |
| `pieces` | `ribbon` 绯色丝带、`silver` 银铃壳、`stone` 月光石 | 只隐藏本人已经拾取的模型、地图标记与操作提示。三件齐全自动合成唯一一枚 `moonbell`。完成后保留三项记录，不再单独显示材料。摇铃没有次数限制，每次进入花海都在营地，回来时返回出发点 |
| `stamps` | `fox balloons sparks post bell baker water apple tree wreath camp moon` | 12 枚到访印章。共享机关可反复玩，每人每种印章只记一次。无气球或仙女棒使用权限也可到访盖章 |
| `secrets` | `echo choir flock aurora foxnote calendar midbell` | 7 项手帐发现。海螺从 `echo` 恢复，水母合唱 `choir` 可在得到授权时解锁 `tide`。无法搭齐狐狸装时可蹲下和狐狸互动 |
| `journey` | 见 `api.catalog().collectibles.journey` | 本人的游园册、挑战进度、书签和合成记录。缺省为空。只回填到当前玩家，不能用附近玩家发来的场景快照补盖章。 |
| `rewards` | `flowers helium clip crown` | 花束、气球、星星发饰、花环。不同地点发放同一纪念只计一次。角色没有使用权限时只保留到访记录，不赋予装备权限 |

- `api.catalog().collectibles` 提供上述完整清单。`api.readCollection()` 返回本人各个分类的数组副本，空游园册可以省略。`api.on('collection', fn)` 只在首次收集时回调，参数含 `type, category, id`，上下文为 `private`。`collect` 和 `secret` 是原有的本地提示，不用再记一份。
- 挂载 `useProfile` 时，`collection` 初始值取自本人进度，默认各类均为空。它不会继承浏览器里的单机存档或上一位玩家的成果。退出后恢复之前的单机状态。
- `api.restoreCollection(partial)` 只在挂载角色时生效。传全部或部分分类都可以，重复条目合并，不删除较新的成果，不重放动画、奖励、提示或向外回调。包含未知分类或编号时整次失败并返回 `false`。切换玩家要先释放上一个角色，不能把另一个人的进度合并过来。
- `setPeer`、`readPeer`、`readSelf`、`apply` 和 `setScene` 不携带个人收集列表。手上拿的道具和身上正穿的衣物仍按外观公开。旁人投影或广播动作不会触发本人的奖励。调试试游不写进度。

### 服务端需要实现

1. **按身份保存**。用已登录会话确定持有人。若账号下有多个角色，按稳定的角色标识分别保存。房间临时编号、昵称、袖章、地图物件编号和设备都不能单独作为持有人。首次入场没有记录时返回空进度。
2. **按人去重**。以“持有人、分类、收集物编号”共同判重。校验编号属于对应分类。相同账号双开、重传、超时后补交时，只首次成功写入能带来新增收益。两名不同玩家同时拾取同一件，各自成功一次。不要删除全服地图中的目标。
3. **保持权限独立**。进度记录不改变账号的专属套装、道具使用名单或有限库存。月光铃合成与解锁由实际拥有的去重记录推导，不能按上报次数累计。是否验证位置、场景完成条件和频率由联机实现决定。对重要奖励，以服务端确认的事实为准。
4. **仅回给本人**。登录、重连、换设备时给出当前角色的私有进度，并同时给出该角色最新授权和库存。不要把个人清单加入公开角色、房间广播、共享状态或位置增量。一个 `interact` 可以引起不同玩家的本地视觉变化，但只有发起人获记一次。
5. **处理中断**。接入方按持有人区分待确认的发现，暂时离线时可保留尚未确认的条目。重连后向同一账号补交缺失项，再用最新进度恢复。丢弃上个角色过期的异步结果。若业务需要撤销记录或拒绝一次拾取，重新挂载服务端确认的完整个人状态，不能用合并接口删除记录。

### 个人进度接入示例

共享动作使用前面的三个回调。保存个人进度再加一个独立的 `collection` 监听。下面的 `saveFind` 由接入方提供。它接到一个人的一条新增记录。需要恢复时通过返回的函数传入本人的最新记录即可。示例用闭包隔离换号前的延迟结果。

```js
function useCharacter(api, profile, saveFind) {
  const restoreSolo = api.useProfile(profile)
  let active = true
  const stop = api.on('collection', ({ category, id }) => {
    if (active) saveFind(category, id)
  })
  return {
    read: () => active ? api.readCollection() : undefined,
    restore: progress => active && api.restoreCollection(progress),
    leave() {
      if (!active) return
      active = false
      stop()
      restoreSolo()
    },
  }
}
```

实际接入时先挂载角色，再接入房间。退出时先停止转发房间事件，再调用 `leave()`，最后注销时钟。`api.useProfile` 只负责当前客户端会话。跨设备持久化由接入方按上面的要求实现。

## 验收

- `npm run test:newyear` 覆盖挂鞭与点火分离、延迟和重复确认、道具互动与灯笼跨端同步。
- `npm run test:collection` 用两个独立浏览器页面，分别按 E 拾取和摇铃往返，验证重复拾取、同设备换号、重登恢复、授权限制和旧数据合并。
- `npm run test:profiles` 验证不同衣橱和库存、永久锁定选项隐藏、回执拒绝和退出恢复。
- `npm run test:room`、`npm run test:shared` 检查座位、互动、远端支架、命中、时间补偿和隐私边界。
- `npm run test:core` 检查地图、分流、权限和纯规则。测试中使用内存回调，不连接实际联机服务。
