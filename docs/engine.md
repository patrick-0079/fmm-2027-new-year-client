# 游戏接口手册

游戏启动后就能独立运行。没有注册任何回调时，所有判定都在本地完成。接入方只需要使用本页的接口，不必修改地图、背包、渲染循环或输入代码。接口只处理游戏内的动作和结果。身份、连接、传输、消息格式、发送频率、校时方法、重连和权限由接入方负责。

联机接入请同时查看 [服务端事件对照表与特殊角色示例](server-events.md)。需要外部确认时，最小组合为 `on('pose')`、`on('change')` 和 `handle('action')`。下文也介绍只观察已执行结果的接法。

## 最小接入

在游戏入口执行前注册一次浏览器事件。下面的代码可以直接在宿主脚本里运行。它会记录互动结果，照常执行单机游戏。

```js
window.addEventListener('fmm:ready', ({ detail: api }) => {
  const stop = api.on('interact', (event, context) => {
    console.log(context.actor, event.zone, event.target, event.outcome)
  })
  window.addEventListener('pagehide', stop, { once: true })
}, { once: true })
```

若宿主自己启动游戏，可用 `import { start } from './src/start.ts'` 和 `await start({ ready(api) { /* 注册 */ } })`。两种启动方式选一种。同一页面只启动一次。默认入口是 `src/main.ts`。正式构建也派发 `fmm:ready`，不需要调试模式。

- `ready` 在小屋和花园可用、存档载入、首帧运行前触发。其他区域分批加载。用 `api.districts()` 读取已就绪的区域，再监听 `district`。
- `api.on(name, fn)` 订阅一个观察点，可注册多个函数。返回值是注销函数。监听器只观察数据，不参与判定。抛错会记到控制台，不中断其他监听器。
- `api.handle(name, fn)` 接管某一类操作。每种操作只能有一个处理函数。再次注册同名处理函数会抛错，先调用上一次返回的注销函数。
- `api.clock(fn)`、`api.contacts(fn)` 和 `api.trace(fn)` 是可选的计算回调，也各返回一个注销函数。
- 不要依赖调试变量或直接修改返回的数据。公开接口类型见 [hooks.ts](../src/hooks.ts)，消息的字段定义见 [events.ts](../src/core/events.ts)，场景结果定义见 [scene-events.ts](../src/core/scene-events.ts)。

## 一次注册，双向接入

下面的适配函数只依赖游戏的公开接口。外部的 `sendResult` 和 `sendPose` 是自己提供的两个函数。它们可以记录数据、更新本地模拟器或交给已有的通信代码。收到别人的数据后分别调用返回值里的 `result` 和 `pose`。不需要导入渲染器，也不用接管主循环。

```js
function attach(api, sendResult, sendPose) {
  const stopResult = api.on('own', (value, context) => sendResult(value, context.at))
  const stopPose = api.on('pose', (value, context) => {
    if (value) sendPose(value, context.at)
  })
  return {
    result: (id, value, at) => api.apply(id, value, at),
    pose: (id, value, at) => api.setPose(id, value, at),
    leave: id => api.remove(id),
    detach() {
      stopResult()
      stopPose()
      api.clearPeers()
    },
  }
}
```

如果接入时游戏已经运行了一段时间，先用 `readSelf()`、`readPose()` 和 `readScene(zone)` 取得当前值。初次同步要区分状态和一次性动作。比如恢复已点亮的灯环用 `setScene`，新投出的雪球用 `apply`。回填前把事件里的时间换算到 `api.now()` 的时间基准，或在开始时使用 `api.clock`。不同实例各自计时，直接传递两边从载入起算的毫秒值会导致动画错位。

## 两种常见接法

### 直接观察本地结果

`own` 只包含自己在主地图产生的可共享结果。接入方可以把这些结果转换为自己需要的形式。其他角色通过 `apply` 回填的结果不会再次触发 `own`。下面示例只打印游戏数据，不生成通信流量。

```js
function observe(api) {
  const stops = [
    api.on('own', (result, { at }) => console.log(at, result)),
    api.on('pose', pose => console.log('位置变化', pose)),
    api.on('travel', ({ zone }) => console.log('所在地图', zone)),
  ]
  return () => stops.forEach(stop => stop())
}
```

### 只接管需要确认的动作

下面的示例用本地延迟代替异步判定。只有坐下需要等待。执行 `stop()` 会撤销仍在等待的请求并恢复默认行为。

```js
function deferSeats(api) {
  const stop = api.handle('sit', ({ key }, finish) => {
    console.log('申请座位', key)
    setTimeout(() => finish.accept(), 120)
  })
  return stop
}
```

处理函数签名是 `(command, finish) => boolean | void | Promise<boolean | void>`。`true` 立即执行默认判定，`false` 立即取消。返回 `undefined` 表示稍后调用 `finish.accept()`、`finish.accept(result)` 或 `finish.cancel()`。也可以返回 Promise，解析为布尔值时含义相同。抛错或 Promise 被拒绝会取消尚未完成的操作。使用外部异步回调时自行处理超时。

- `accept()` 使用确认时的游戏状态做一次判定。
- `accept(result, at?)` 使用外部已确定的游戏结果。`at` 是对齐到游戏时钟的非负整数毫秒，场景结果必须与 `result.at` 一致。只想指定时刻可用 `accept(undefined, at)`。适合穿环、对焦、烤面包等由外部决定是否完成的动作。类型、互动目标、区域、座位或道具必须与原操作一致。结果可以来自同一套纯规则，见下文。
- 每次操作只能完成一次。成功返回 `true`，重复调用、结果不匹配、注销后调用都返回 `false`。传入错误结果后这次操作已结束。
- `api.cancelPending()` 撤销全部待处理操作。传入具体操作名可单独撤销同类请求。换装和入座各只保留最新申请，移动或跳跃也会取消未完成的入座。切换花海、回家、图形上下文丢失或恢复时自动撤销。未完成的操作最多同时保留 128 个。超出时拒绝新增操作。
- 如果已经用 `handle` 处理某个动作，确认后仍会触发 `own`。同一动作只在一个位置向外传递。已确认的自己动作通过 `finish` 完成，旁人的动作通过 `apply` 显示。

## 观察点

所有监听器都收到 `(value, context)`。上下文包含 `actor`、`scope` 和 `at`。自己对应 `actor === null`，其他人使用调用方传给 `apply` 或 `setPose` 的标识。时间单位为毫秒。共享的游戏结果属于 `room`，个人事件属于 `private`。即使没有联机，这两个范围也保持相同含义。

| 观察点 | 触发时机与值 |
| --- | --- |
| `command` | 本地可共享操作交给处理函数之前。包含动作参数，不包含结果。 |
| `change` | 已经在本地生效的 `held, rise, presence, tripod`，还有初次公布或未接管的 `dress`。通过 `handle` 确认的换装不会再触发 `change`。 |
| `event` | 任意已应用的游戏事件，包括个人事件和其他角色事件。 |
| `own` | 自己已应用的可共享结果。适合观察型适配。 |
| `input` | 主地图每个模拟帧，移动前的 `forward, right, lookX, lookY, jump, sprint, crouch, yaw, pitch, dt`。包含视角旋转后的朝向和俯仰弧度，`dt` 单位为秒。没有按键文本。 |
| `pose` | 首帧和位置、朝向、着地、蹲姿发生变化的帧。进入花海时传 `undefined`。 |
| `frame` | 场景表现更新时，每帧一次。值为 `{ dt, time, zone }`，`dt` 单位为秒，`time` 单位为毫秒。 |

单个结果还会触发同名观察点。比如 `api.on('launch', fn)` 可观察所有角色燃放烟花。相同结果依次通知 `event`、同名观察点、符合条件的 `own`。不需要同时订阅三个。

### 可共享结果

| 名称 | 参数和含义 | 可接管 |
| --- | --- | --- |
| `interact` | 通过互动键触发，参数为 `zone, target`。结果还包含 `at, outcome, changes` 和可选的 `carry`。 | 是 |
| `impact` | 雪球或手持礼花命中场景。字段同上。以命中物所在区域为准。 | 是 |
| `align` | 相机稳定对准目标后触发，`zone` 固定为 `courage`，`target` 为具体花灯。结果格式与 `interact` 一致。 | 是 |
| `sit` | `key` 是独立座位编号，如 `bed/1`。使用 `catalog().seats` 查询。 | 是 |
| `rise` | 已起身。再次互动、移动、跳跃和传送都经过这一处。 | 否 |
| `gesture` | `kind` 取 `swing` 或 `wave`。 | 是 |
| `launch` | `flight` 含 `item, pos, velocity, yaw, seed` 和可选的 `mount`。位置和速度为 `{x,y,z}`。挂鞭的 `mount` 为 `wall` 或 `ceiling`，位置是绳顶。 | 是 |
| `tend` | `item, pos, seed` 引用场内道具。左键或 E 点燃挂鞭、逗奶蛙、挠醒狮、点亮爪印或给列车装星。 | 是 |
| `use` | `item` 可以是 `sparkler, flowers, helium` 或目录中的任意 `lanterns`、`trinkets` 项。结果附带 `carry`，包括 `lamp, lampStyle?, balloon, bouquet, sparkUntil`。 | 是 |
| `held` | `item` 为选中物品 ID 或 `null`。换槽或修改背包使手持物改变时触发。 | 否 |
| `dress` | `dress` 包含决定模型和碰撞的 `form`、穿搭和自绘贴图 `look`，以及可选的固定袖章 `badge`。不含收藏、库存或权限。 | 是 |
| `tripod` | 放下相机支架时 `stand` 为底座的 `{x,y,z,yaw}`，收起时为 `null`。有实体碰撞。取景方向、定时和照片留在本机。 | 否 |
| `join, leave` | 外部角色加入或移除。首次提供有效角色数据时自动加入。 | 否 |
| `presence` | 进入花海时 `visible` 变成 `false`，返回主地图时变成 `true`。外部隐藏角色时会释放座位和过时的位置记录，恢复后再提供新姿态。 | 否 |

`handle('action', fn)` 同时处理表中所有标为可接管的操作。若某类操作另有同名处理函数，优先调用该函数。移动、起身、摆放支架和选中道具在本地即时执行。试穿与收藏保存在本机，只有确认穿戴的变化才需要裁决。未注册处理函数的操作不等待外部回调。

挂鞭的放置和点火可以由不同的角色完成。接管 `action` 的客户端会在确认后显示道具或触发反馈。手持礼花、雪球击中场内道具的效果由飞行轨迹驱动。详情见[烟花与年货](server-events.md#烟花与年货)。

### 本地事件

| 名称 | 数据 |
| --- | --- |
| `district` | 区域可用，包含 `zone`。 |
| `travel, respawn` | 花海往返或回家完成，包含 `zone`。 |
| `inventory` | 初始背包或背包修订号变化，包含 `revision`，不传整个存档。 |
| `collection` | 每次新获得个人收集物时发出一次 `{category, id}`。只交给本人的进度保存回调，见[个人收集](server-events.md#个人收集)。 |
| `collect` | 拾取月光铃材料，包含 `piece, ready`。 |
| `challenge` | 个人挑战的进度通知，见下方的三维小游戏。 |
| `secret` | 发现彩蛋，包含 `key`。 |
| `wardrobe` | 在裁缝铺或小屋打开衣橱，包含 `target`。 |
| `menu` | `page` 是面板页面标识，关闭时为 `null`。 |
| `view` | 切换视角后给出 `first`。 |
| `camera` | `action` 取 `tripod, pack, timer, cancel, shutter, saved, error`。没有图片内容。 |
| `postcard` | `action` 取 `write, send`。不含正文。投递完成时另有可共享的邮筒动作。 |
| `shell` | 使用海螺。 |
| `festival` | 跨过倒数十秒、零点、烟花散场时，`phase` 取 `countdown, midnight, finish`。首次载入不会补播过去的提示。 |
| `context` | 图形上下文变化，`state` 取 `lost, restored`。 |

阅读、个人收集、印台、花海等也会触发同名的 `interact` 或其他游戏事件，但范围为 `private`。个人操作不交给 `handle`。花海位置、照片和贺卡正文均不在 `own` 数据内。

## 回填与读取

```js
function showVisitor(api, id) {
  const me = api.readPose()
  if (!me) return
  api.setPose(id, { ...me, x: me.x + 2 })
  api.apply(id, { type: 'dress', dress: api.readSelf().dress })
  api.apply(id, { type: 'gesture', kind: 'wave' })
  return () => api.remove(id)
}
```

| 接口 | 用法 |
| --- | --- |
| `readPose()` | 返回当前主地图姿态，花海返回 `undefined`。 |
| `readSelf()` | 获取当前角色的 `hand, dress, seat, carry, visible, tripod`。姿态另读。 |
| `useProfile(profile)` | 接受本人专属衣橱、身体限制、标记、道具和库存。返回还原单机的函数，详见[角色示例](server-events.md#角色和道具授权)。 |
| `readCollection()`、`restoreCollection(partial)` | 读取或合并本人的 `pieces, stamps, rewards, secrets`。仅挂载角色后可合并，重复恢复不发奖也不通知。 |
| `setStock(stock)`、`readStock()` | 整份替换或读取本人的有限库存。返回成功标志或库存副本。 |
| `setSelf(patch)` | 静默回填本人 `pose, hand, dress, seat, carry` 的部分或全部字段。主地图可用，验证碰撞、座位和角色授权，失败返回 `false`。 |
| `wave()`、`requestSeat(key)` | 发起招手或申请座位。传 `null` 取消入座并起身。返回值表示请求是否受理，异步确认后才执行。 |
| `notify(text)` | 以纯文本显示简短提示，最多 240 个字符。 |
| `correctPose(pose)` | 修正本机角色的主地图姿态，保留镜头俯仰和已放置道具。非法位置、墙内、离开地图、坐下和花海状态会返回 `false`。修正后的姿态按正常变化通知，避免把自己发送的每帧姿态原样回填。 |
| `suspendInput()` | 宿主打开面板时调用，会停止移动并释放鼠标。返回一个恢复函数。可嵌套，最后一个恢复函数执行后才重新接收输入。 |
| `project(id)` | 返回一个可见远端角色头顶的画面坐标 `{x,y}`，左上角为 (0,0)，右下角为 (1,1)。没有在绘制、尚未加载或在视口外时返回 `undefined`。可在 `frame` 中绘制自己的名字标签，不判断墙体遮挡。 |
| `setPose(id, pose, at?)` | 新增或更新外部角色。时间缺省为游戏当前时间。忽略相同或更早的采样时间，返回是否接受。 |
| `setPeer(id, patch, at?)` | 回填其他玩家 `visible, pose, hand, dress, seat, carry, tripod`，只替换提供的字段，传入姿态会重置插值。首次生效时加入。 |
| `peers()`、`readPeer(id)` | 列出远端标识或获得指定角色的公开副本。若已有姿态会附带采样时刻 `at`。 |
| `apply(id, result, at?)` | 显示其他角色的结果并应用场景变化。不会再次触发 `command`、`handle` 或 `own`，也不会给本地玩家发奖励。返回是否应用成功。 |
| `remove(id)`、`clearPeers()` | 移除一个或全部外部角色，释放相应座位和显示资源。 |
| `setInterpolation(ms)` | 设置远端显示缓冲，默认 70 毫秒，可取 0 至 250。只影响显示。 |
| `districts()` | 已加载区域 ID 数组。主地图包括 `garden, town, courage, hill, ridge, tide, dream`，花海为 `meadow`。 |
| `readResumePose()` | 与 `readPose()` 对应，移动设施和书中乘具改用登乘前的落脚点，供本人的会话恢复。 |
| `catalog()` | 已加载的主地图互动点 `actions`、座位 `seats` 和可命中目标 ID `impacts`，另有三个小游戏的点位 `challenges`、每类动作的默认分流 `routing`、物品 `items`、可限量道具 `supplies`、`lanterns`、`trinkets`、`launchers`、`hangable` 和 `tendables` 五类道具 ID 列表、套装 `suits`、袖章数 `badgeCount` 和个人收集目录 `collectibles`。 |
| `readScene(zone)` | 单个主地图区域的共享状态数组。每项为 `{key, count, at}`。 |
| `setScene(zone, marks)` | 用整份状态替换一个区域的共享记录，保留个人记录，不重放通知、音效或奖励。允许在该区域开始渲染前调用。 |
| `now()` | 当前游戏逻辑时刻，单位为毫秒。 |

角色 ID 支持非空字符串或安全整数。请保证同一角色使用同一个标识。传入其他角色的每个动作结果一次即可。`apply` 不推断两次相同动作是重试还是玩家真的连续操作了两次。外部来源的去重、顺序和重放策略由调用方决定。

姿态字段为 `{x, y, z, yaw, grounded, crouching}`。长度以世界单位计，Y 轴朝上，位置是脚底。朝向单位为弧度，0 朝向 −Z，正方向转向 −X。固定座位保留起身位置，人物由座位编号定位。移动设施保留站台的座位编号，实时发送乘客位置。地图编辑使用分区局部坐标，公开互动点和座位都是主地图世界坐标。交互物的 `angle` 是模型角度，和角色的 `yaw` 用途不同。

## 场景结果与规则

`interact`、`impact` 和 `align` 的 `outcome` 取 `ok, wait, hit, miss, win, repeat`。每个 `changes` 元素是 `{key, count, at}` 的绝对值，或表示删除的 `{key, count: null}`。同一次互动可能改变多条记录，请整组应用。比如重新取球会一起清除三个圆环的点亮记录及完成标记。不能用某个目标的结果去改写其他开关。一次结果里不允许出现重复的 `key`。

如果需要在独立环境运行游戏判定，可直接导入 `src/core` 的纯 TypeScript 模块，不需要 DOM、WebGL 或 Three.js。

```ts
import { Timeline } from './src/core/timeline.ts'
import { decideScene } from './src/core/scene-events.ts'

const scene = new Timeline()
const result = decideScene(scene, {
  type: 'align', zone: 'courage', target: 'budDawn',
}, 1200)
scene.t = result.at / 1000
scene.apply(result.changes)
```

- [scene-events.ts](../src/core/scene-events.ts) 定义 `actionScope`、互动结果和谜题状态。`decideScene` 不修改原状态，确认后再 `apply`。涉及手持物变化的互动还需要对应的 `carry` 结果，可直接观察 `own` 获取游戏产生的完整结果。
- [seats.ts](../src/core/seats.ts) 提供 `slotsFor`、`withinReach` 和 `nearestAction`。运行 `npm run layout` 可离线导出 `tmp/layout.json`，含完整主地图互动点、座位和命中目标。导出文件随地图重新生成。
- [movement.ts](../src/core/movement.ts) 提供角色移动和重力。[flight.ts](../src/core/flight.ts) 提供 `planFlight`、`flightBounds` 和 `fly`。烟花碰撞箱由道具种类和落点重建，远端投掷物只显示碰撞，不重复触发命中判定。

## 三维小游戏

`api.on('challenge', fn)` 只报告本机玩家的进度，无需依赖画面识别。参数包含 `game`、`phase`、`current`、`total`。阶段为 `start`、`step`、`finish` 或 `reset`。只有本机行动产生这些通知，回填其他玩家的结果只改变共享的场景状态。

| 玩法 | 监听与回填 | 判定与位置 |
| --- | --- | --- |
| 雪夜踏星 `trail` | 个人进度，首个礼盒触发 `start`，依次跳完 9 个礼盒触发 `finish`。另有 `elapsedMs` 与可选的本次页面最佳时间 `bestMs`。跌落中断本轮时触发 `reset`。 | `catalog().challenges.trail` 按顺序给出每个礼盒顶面中心和边长。可用独立的 `StarTrail.advance(position, grounded, dt)` 复用落点判定。 |
| 飞雪穿环 `hoops` | `interact` 的 `range` 取球重开。雪球或手持礼花穿过 `hoopRose`、`hoopGold`、`hoopIce` 时产生 `impact`。重复命中仍有反馈，不增加已点亮的环数。 | `challenges.hoops` 给出投掷位置、半径、最小飞行距离和环心。独立调用 `fly` 时给末尾的主地图标志传 `true`，花海保持关闭。 |
| 借景寻星 `focus` | `interact` 领取相机或查看提示。对准后只提交一次 `align`。完成后在 `constellation` 可重看星河，在任一花灯互动则重开。 | `challenges.focus` 含注视时长、拍摄机位、光圈和远处的星星。目标 `budDawn`、`budSun`、`budDusk` 分别对应状态 `lightDawn`、`lightSun`、`lightDusk`。 |

判定见 [trials.ts](../src/core/trials.ts) 和 [hoops.ts](../src/core/hoops.ts)。`inFocus` 的视线起点是相机的世界坐标，方向向量必须归一化。小游戏只读取几何数据，不会保存图片。若希望由外部判断结果，注册 `handle('align', ...)` 或 `handle('impact', ...)`。调用方自行决定验证方法。不要把客户端通知当成身份或权限依据。

## 可选的时间和物理回调

- `clock(() => milliseconds)` 可提供已经校准的当前时间。应返回与 `Date.now()` 同单位的毫秒值。默认昼夜和新年倒计时使用系统时钟，场景时长使用本地模拟时间。需要让多端的绝对时刻一致时，在初始回调里注册同一时间基准。注册会立即采样一次，随后每帧采样。先注册 `clock`，再在同一回调里用 `api.now()`、`setScene` 和 `setPose` 读取或回填数据。注册和注销会同步调整场景、姿态和手持焰火的时间。切回本地时，早于本局起点的时间戳截为 0。回调抛错或返回无效时间时自动注销，恢复本地时钟。
- `contacts((position, grounded, crouching, blocks, terrain, dt) => moveStep)` 在行走物理子步前准备一次额外接触。返回 `undefined` 使用原来的 `stride`，返回替代函数时签名与 [stride](../src/rules.ts) 一致。必须保留模型半径、蹲姿、地面和楼层检查。不要改写传入的地图碰撞数组。
- `trace((origin, direction, limit, radius, shooter) => distance)` 可补充指向和投掷碰撞。方向为单位向量，返回射线上最近接触距离或 `undefined`。半径为 0 时只查询准星，正值表示飞行物半径。`shooter` 为投掷者，自己是 `null`，其他人为接入方提供的标识。检测角色碰撞时跳过投掷者。回调需要同步返回。两个物理回调仅在主地图上使用。回调抛错或提供非法的物理结果时会自动注销，当前帧继续使用本地规则。

## 性能和延迟

- 移动与镜头每帧在本地更新。`pose` 只在数值变化时通知，不规定如何发送。外部处理较慢时，保留最新姿态即可。不要把耗时计算放进 `input`、`frame`、`contacts` 或 `trace`。
- 对低延迟动作可直接订阅 `own`，或在处理函数里返回 `true`。只有需要外部确认的动作才延后 `finish.accept`。一次延后只影响该操作，不暂停渲染循环。
- 外部角色最多保留 12 个位置采样，短时外推限制在 80 毫秒。跨越大距离时直接切换落点。远处角色不创建完整模型，服装仅在换装后重建。高负载下复用网格，限制当帧新模型数量。
- 没有注册接口时不会建立连接、轮询或发送数据。解除适配时调用各注销函数及 `clearPeers()`。需要替换共享场景时另行调用 `setScene`。退出不会清除本机背包、照片或信物。

## 验证

`npm run test:newyear` 用两份浏览器客户端验证挂鞭、取消、确认、点火、碰撞释放和灯笼款式，同时检查奶蛙、爪印、织星笔、仙女棒和手持年货。

运行 `npm run test:collection` 检查两名玩家的收集和跨账号恢复，`npm run test:profiles` 检查专属角色和库存，`npm run test:shared` 检查支架与投掷者区分。运行 `npm run test:core` 检查核心模块的无浏览器依赖、判定、座位、个人数据边界和重放。执行 `npm run release` 后，`npm run test:entry` 会通过正式版公开接口和键盘实测九个礼盒的连续跳跃、三次穿环和三处对焦，核对 `challenge` 顺序，示例见 [entry.mjs](../tests/entry.mjs)。运行 `npm run test:room` 可查看 [双客户端接入示例](../tests/room.mjs)。测试使用内存里的 [判定夹具](../tests/room-fixture.ts)，正式页面不会加载它。

## 嵌入式运行

独立页面直接调用 `boot()`，沿用原有存档键和浏览器全屏、下载行为。宿主如需隔离数据，应在引擎读取设置前调用一次 `installHost`，传入稳定且不含身份信息的 `scope`。本地设置与照片使用相同命名空间。宿主可提供全屏切换、导出 PNG 和系统暂停信号。适配触屏的宿主可以设置 `screen.handheld`，竖屏时提醒旋转，横屏时直接游玩。系统恢复不会解除游戏主动设置的暂停。切换存档时销毁当前文档，在新文档中重新接入，避免延迟写入进入另一份存档。
