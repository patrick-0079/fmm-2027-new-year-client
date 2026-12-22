import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'
import { launch, watch } from '../tests/browser-support.mjs'
import { MIDNIGHT } from '../src/rules.ts'
import { marks } from '../src/landmarks.ts'

// Take all stills from the playable scenes. No photograph, model or lighting
// is substituted for the real gameplay renderer. The browser profile is fresh.
export async function capture() {
  const server = await createServer({
    mode: 'debug',
    server: { host: '127.0.0.1', port: 5217, hmr: false },
    logLevel: 'error',
  })
  let browser
  await server.listen()
  try {
    browser = await launch()
    const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
    const errors = watch(p)
    await p.addInitScript(() => localStorage.setItem('fufu2027.seed', '2027'))
    await p.goto(server.resolvedUrls.local[0])
    await p.waitForFunction(() => window.game?.sources.size === 5)
    const out = 'artifacts/stills/'
    await mkdir(out, { recursive: true })
    const frames = []
    const key = (k) => p.keyboard.press(k)
    const wait = (fn, arg = null) => p.waitForFunction(fn, arg)
    const night = -5300
    const view = async (
      label,
      { first = false, clean = false, time = night, suit = 'berry', hud = false, slot = 0 } = {}
    ) => {
      const mark = Array.isArray(label) ? label : marks.find((i) => i[0] === label).slice(1)
      await p.evaluate(
        ({ mark, first, clean, now, suit, hud, slot }) => {
          game.go(...mark)
          game.clock.set(now, Date.now())
          game.clock.pause(true, Date.now())
          game.quality = 'high'
          game.first = first
          game.hideActor = clean
          game.pack.select(slot)
          game.wardrobe.wearSet(suit)
          game.resize()
          document.querySelector('#hud').hidden = !hud
          document.querySelector('#speech').hidden = true
          document.querySelector('#tip').hidden = true
        },
        { mark, first, clean, now: MIDNIGHT + time * 1000, suit, hud, slot }
      )
    }
    const still = async (id, title, place, description, delay = 365, secret = false) => {
      await p.waitForTimeout(delay)
      const jpg = await p.screenshot({ path: out + id + '.jpg', type: 'jpeg', quality: 95 })
      assert.ok(jpg.length > 18000, id)
      frames.push({
        title,
        place,
        description,
        secret,
        url: 'data:image/jpeg;base64,' + jpg.toString('base64'),
      })
      console.log('实机画面', id, title)
    }
    await view('大屏观赏位', { time: 1.62 })
    await still(
      'midnight',
      '元旦零点',
      '爱心广场 · 第三人称',
      '北京时间 2027 年 1 月 1 日零点，烟花会自动绽放。'
    )
    await view('花拱门', { hud: true })
    await still(
      'entry',
      '从花拱门出发',
      '初雪花园 · 夜晚',
      'WASD 移动，方向键环顾，V 切换视角，Q 锁定或释放鼠标。按 / 查看完整按键。'
    )
    await key('b')
    await p.waitForSelector('#backpack:visible')
    await still(
      'bag',
      '旅行背包',
      '初雪花园 · 整理行囊',
      'B 或 I 打开背包，方向键选格，空格拿起或放下。按 Y 可直接进入衣橱。'
    )
    await key('y')
    await key('ArrowDown')
    await p.waitForSelector('#ensemble-list [data-choice="nova"]:focus')
    await wait(() =>
      Array.from(document.querySelectorAll('#ensemble-list button:not(:disabled) canvas')).every(
        (c) => c.width === 208
      )
    )
    await wait(() =>
      document
        .querySelector('#wardrobe-doll')
        .getContext('2d')
        .getImageData(0, 0, 338, 442)
        .data.some((n) => n > 10)
    )
    await still(
      'wardrobe',
      '星河魔法师',
      '角色衣橱 · 试穿',
      'Y 打开衣橱，1–6 切换套装、造型、穿搭、配饰、体型和定制。A、D 旋转人物，Enter 保存。'
    )
    await key('5')
    await key('ArrowRight')
    await key('ArrowDown')
    await key('ArrowRight')
    await still(
      'shape',
      '体型与比例',
      '角色衣橱 · 体型',
      '芙芙、雪芽、长风都能穿同一套衣服。微调身高、体宽、腿长比例和头部大小，左边会显示站高、蹲高和碰撞直径。'
    )
    await key('1')
    await p.click('#ensemble-list [data-choice="plum"]')
    await key('6')
    await p.selectOption('#fabric-pattern', 'bloom')
    await p.click('[data-ink="thread"]')
    await p.locator('#swatches button').nth(3).click()
    await p.click('[data-ink="brush"]')
    await p.locator('#swatches button').nth(7).click()
    await p.focus('#fabric-grid')
    await key('Space')
    await key('v')
    await still(
      'studio',
      '像素织纹',
      '角色衣橱 · 定制',
      '选择上衣、裤裙、鞋子、帽子或背饰，自选款式、底色和花纹。用画笔点缀或直接用方向键和空格绘画，按 Z 撤销。'
    )
    await key('Escape')
    await key('Escape')
    await view(['garden', 0, 10, 0, 1.06], { suit: 'nova', slot: 1 })
    await key('r')
    await wait(() => game.toys.active.length > 0)
    await p.evaluate(() => (game.toys.active[0].age = 2.606))
    await still(
      'heart',
      '亲手点燃烟花',
      '初雪花园 · 双层爱心',
      '选中烟花，在空地上按右键或 R 放下。点火后记得抬头看。',
      172
    )
    await view(['garden', 0, 11.09, 0, -0.195], { first: true, suit: 'spring', slot: 3 })
    await key('r')
    await wait(() => game.toys.active.length > 0)
    await p.evaluate(() => (game.toys.active[0].age = 2.22))
    await still(
      'gold',
      '金穗喷泉',
      '初雪花园 · 手持视角',
      '脚边的小火树会喷出一簇簇金光。背包里的烟花可以无限次燃放。',
      174
    )
    for (const [id, title, description, pitch, age] of [
      ['willow', '鎏金垂柳', '抬头等一等，金色的柳枝会慢慢垂落。', 1.23, 3.24],
      ['frost', '六角冰花', '冰蓝色的光沿着六条晶枝展开，在枝尖碎成星点。', 1.23, 2.6],
      ['peony', '锦绣牡丹', '金色花蕊外，紫色和红色的花瓣一层层散开。', 1.23, 2.6],
      ['saturn', '星环漫游', '一圈金色的星环，斜斜绕着冰蓝色的星球。', 1.23, 2.59],
      ['butterfly', '流萤蝶梦', '一对粉色和薄荷色的翅膀在夜空中舒展。', 1.23, 2.58],
      ['digits', '你好 2027', '点火后留在发射点后面，仰头看看今年的数字。', 1.23, 2.55],
      ['fan', '孔雀开屏', '七束火花从中间向两侧绽开。', 0.026, 3.105],
      ['lotus', '浮灯映莲', '三层花瓣依次浮起来，等一等，花心还会亮起金色。', -0.151, 1.713],
      ['waterfall', '银河垂帘', '从门廊的横梁淌下一帘银光。靠近点，还能从两根立柱间走过去。', -0.162, 2.257],
      ['pinwheel', '锦鲤花轮', '红金色的转轮架在木座上，轮缘带起一串火花。', -0.131, 2.278],
      ['spiral', '双螺旋', '一青一紫，两股火光螺旋上升。', 0.13, 1.783],
      ['stardust', '星光魔杖', '朝准星发射一枚金色的星星。', 0.683, 0.289],
      ['meteor', '彗尾礼炮', '彗星在空中留下一道蓝光，再绽成两圈相交的星环。', 0.689, 0.271],
      ['confetti', '缤纷礼筒', '彩纸从手里飞出去，在屋内也能用。', 0.544, 0.197],
      ['wheel', '流光风车', '架在雪地上的风车转起来，洒出青绿和金橙两色的火星。', -0.27, 2.31],
      ['rosette', '双喜盘炮', '两簇火光沿着炮盘追逐，身后的红鞭逐个燃尽。', -0.418, 0.85],
      ['thunder', '步步高双响', '先听见地面的一声脆响，再看一朵金花跃到半空。', -0.232, 1.05],
    ]) {
      await view(['garden', 0, 11.09, 0, pitch], { first: true, clean: true })
      const slot = await p.evaluate((id) => {
        const source = game.pack.slots.indexOf(id)
        game.pack.swap(0, source)
        return source
      }, id)
      await key('r')
      await wait((id) => game.toys.active[0]?.id === id, id)
      const hand = ['stardust', 'meteor', 'confetti'].includes(id)
      if (hand) await wait(() => game.toys.active[0]?.stage === 1)
      await p.evaluate((age) => (game.toys.active[0].age = age), age)
      await still(
        id,
        title,
        '初雪花园 · ' + (hand ? '手持发射' : pitch > 1 ? '高空礼花' : '雪地焰火'),
        description,
        95
      )
      await p.evaluate((slot) => game.pack.swap(0, slot), slot)
    }
    await view('花拱门', { hud: true, time: -20620, suit: 'spring', first: true })
    const cameraSlot = await p.evaluate(() => game.pack.slots.indexOf('camera'))
    await key('p')
    await wait(() => game.hero.toolFirst.visible && game.pack.hand === 'camera')
    await still(
      'camera',
      '雪夜取景',
      '照相机 · 第一人称',
      '按 P 拿出相机，右键或再按 P 拍照。保存的照片里不会出现取景框和第一人称手臂。'
    )
    await key('r')
    await p.waitForSelector('#last-shot:visible')
    await key('t')
    await wait(() => game.selfie && game.hero.root.visible)
    await p.waitForTimeout(500)
    await key('p')
    await key('k')
    await wait(
      () =>
        document.getElementById('photo-count').innerText === '2 / 2' &&
        document.getElementById('photo').naturalWidth > 0
    )
    await still(
      'photos',
      '新年合影',
      '照相机 · 本机相册',
      '按 T 切换自拍。按 K 打开相册，翻看照片并下载 PNG 原图。'
    )
    await key('k')
    await key('t')
    await p.evaluate(() => {
      game.first = false
      game.home()
    })
    await key('u')
    await wait(() => game.tripod.viewing)
    await key('n')
    await key('p')
    await p.waitForSelector('#cancel-capture:visible')
    await p.evaluate(() => {
      document.querySelector('#tip').hidden = true
    })
    await still(
      'tripod',
      '三脚架合影',
      '照相机 · 定时拍照',
      'U 架好相机，方向键调整取景。用 N 选定时，按 P 后可以走进画面。'
    )
    await key('p')
    await key('u')
    await p.evaluate((source) => game.pack.swap(game.pack.slots.indexOf('camera'), source), cameraSlot)
    for (const [id, title, place, description, pose] of [
      [
        'range',
        '雪花靶场',
        '初雪花园',
        '靠近按 E 领取雪球，往后走几步，看看能不能把三块靶子都翻过来。',
        ['garden', -4.924, -5.82, Math.PI / 2, -0.073],
      ],
      [
        'musicbox',
        '雪兔八音盒',
        '晚安小屋 · 二楼',
        '走到衣橱边的北窗，按 E 拧动发条，听一首小小的圆舞曲。',
        ['garden', -4.168, -22.54, 0, -0.269, 5.74],
      ],
      [
        'cocoa',
        '热可可小车',
        '迎新小镇',
        '按 E 接一杯热可可。再来一杯，尝尝另一种配料。',
        ['town', -4.946, -4.356, 0.86, -0.135],
      ],
      [
        'fortune',
        '新年签',
        '迎新小镇',
        '到工坊附近的摊子摇一支签，读一读新年的寄语。',
        ['town', 4.96, -4.363, -0.86, -0.135],
      ],
      [
        'chimes',
        '五音台',
        '勇气花园',
        '按牌子上的数字依次敲响五音台。可以走近按 E，也可以站远些投雪球。',
        ['courage', 13.38, 0.474, -Math.PI, -0.102],
      ],
      [
        'windmill',
        '花风车',
        '勇气花园',
        '拨动花风车，换个方向，等风吹过来。',
        ['courage', -1.443, -7.742, 0.84, 0],
      ],
      [
        'telescope',
        '寻星镜',
        '月铃坡',
        '靠近按 E 转动寻星镜，抬头找找星光连成的鲸鱼。',
        ['hill', -3.13, -2.779, 0.57, 0.049],
      ],
    ]) {
      await view(pose, { first: true, clean: true })
      if (['musicbox', 'cocoa', 'fortune', 'windmill'].includes(id))
        await p.evaluate((id) => game.motion.trigger(id), id)
      await still(id, title, place, description, id === 'fortune' ? 1187 : 741)
    }
    await view(['garden', 7.029, 1.696, -0.513, 0.221], { first: true, clean: true, time: -7.1 })
    await still(
      'screen',
      '最后十秒',
      '露天放映场 · 矢量大屏',
      '元旦海报、最后十秒和新年祝福各有一幅画面。屋里的粉色电视也会同步倒数。'
    )
    await view(['garden', 0.055, -14.46, 0, 0.168], { first: true, clean: true })
    await still(
      'parlour',
      '壁炉旁的热可可',
      '晚安小屋 · 一楼',
      '客厅中央挑空，火光照着方格沙发。走到窗前，可以从屋里看烟花。'
    )
    await view(['garden', -1.13, -15.756, 0.013, -0.421], { first: true, suit: 'ember' })
    await still(
      'fox',
      '等你回家的狐狸',
      '晚安小屋 · 地毯',
      '靠近后按 E 和它打招呼。试试穿一套和它很像的衣服。'
    )
    await view('小屋楼梯', { first: true, clean: true })
    await still(
      'steps',
      '踏上红毯',
      '晚安小屋 · 楼梯',
      '从大门右侧走上二楼。走路时能听到地毯和木板上的脚步声不同。'
    )
    await view('二楼回廊', { first: true, clean: true })
    await still(
      'loft',
      '从回廊望向客厅',
      '晚安小屋 · 二楼',
      '沿着回廊去卧室，找到衣橱和书桌。楼上还藏着一张特别的日历。'
    )
    await view('星光卧室', { first: true, clean: true })
    await still('room', '星光卧室', '晚安小屋 · 二楼', '床边能坐下来歇脚。离开时按移动键或再次互动起身。')
    await view(['garden', -3.912, 7.623, 0.936, -0.166], { first: true, clean: true, time: -43200 })
    await still(
      'day',
      '正午的雪人',
      '初雪花园 · 白天',
      '日光、阴影和路灯跟随北京时间。靠近雪人，可以给它换一条围巾。'
    )
    await view(['town', 0, 12, 0, -0.062], { suit: 'spring' })
    await still(
      'town',
      '星旗飘过喷泉',
      '迎新小镇 · 广场',
      '沿着广场逛八家店铺。喷泉旁有新年邮局、烘焙屋、焰火铺和衣坊。'
    )
    await view(['town', -8.571, -4.432, 1.147, 0.079], { first: true, clean: true })
    await still(
      'shops',
      '雪街上的橱窗',
      '迎新小镇 · 店铺',
      '店铺都能走进去。在新年邮局写一张本地贺卡，之后可以在手帐重读。'
    )
    await view(['town', -16.36, -9.933, Math.PI / 2, 0.052], { first: true, clean: true })
    await still(
      'inside',
      '等候投递的信',
      '迎新小镇 · 邮局',
      '靠近柜台按 E，写下给新年的话。挑好邮票后，就能把贺卡留在这台设备上。'
    )
    await view(['town', 0, -6.13, 0, 0.549], { first: true, clean: true })
    await still(
      'tower',
      '迎新钟楼',
      '迎新小镇 · 塔下',
      '金色表盘会走时。从正门进入，沿三段回转楼梯走上观景台。'
    )
    await view('敲钟', { first: true, clean: true })
    await key('e')
    await still('bell', '亲手敲钟', '迎新钟楼 · 顶层', '站在铜钟前按 E。钟声会在镇子上空慢慢散开。')
    await view('观景台', { first: true, clean: true, time: -21800 })
    await still(
      'deck',
      '屋顶上的暮色',
      '迎新钟楼 · 观景台',
      '俯瞰雪街和喷泉。按住 Ctrl 或按 C 切换蹲姿，在台阶边可以慢慢移动。'
    )
    await view(['courage', 0.26, 10.16, 0.371, -0.046], { suit: 'forest', time: -22700 })
    await still(
      'tree',
      '古树下的心愿签',
      '勇气花园 · 黄昏',
      '在花圃里浇水，给古树系上心愿签，再过石桥去摇苹果树。'
    )
    await view(['hill', 0, 9.923, 0, -0.107], { suit: 'bunny' })
    await still(
      'moon',
      '星光下的雪路',
      '月铃坡 · 月牙亭',
      '沿西边的栈道走到月牙亭。亭子旁的小路也通往迎新小镇。'
    )
    await view('花拱门', { hud: true })
    await key('g')
    await still(
      'map',
      '一张连通的地图',
      '主地图 · 三枚信物',
      '按 G 找到青色菱形标记的三件信物。靠近按 E 拾取，集齐后自动合成月光铃。'
    )
    await key('g')
    await key('Tab')
    await still(
      'settings',
      '画面与声音',
      '预览站 · 游戏设置',
      'Tab 或 O 打开设置。用上下键选择，左右键调节。按 Tab 切换焦点，Enter 确认。'
    )
    await key('/')
    await still(
      'keys',
      '按键指南',
      '预览站 · 快捷键',
      '按 / 或 ? 查看按键指南，按 Esc 回到游戏。长面板可以用 Page Up 和 Page Down 翻页。'
    )
    await key('Escape')
    await key('F3')
    await wait(() => document.getElementById('stats').textContent.includes('5/5'))
    await still(
      'debug',
      '验收调试',
      '预览站 · F3',
      '仅在调试构建中提供。可以快速定位、调节时间、试用月光铃或查看碰撞体。'
    )
    await key('F3')
    for (const id of ['silver', 'ribbon', 'stone']) {
      const coords = await p.evaluate((id) => {
        const a = game.build.actions.find((a) => a.id === id)
        return [a.x, a.z]
      }, id)
      await p.evaluate(([x, z]) => game.teleport(x, z + 1.335, 0, -0.304), coords)
      await wait((id) => game.near()?.id === id, id)
      await key('e')
    }
    await wait(() => game.ready)
    await key('l')
    await wait(() => game.away && !document.getElementById('crossfade').classList.contains('active'))
    await p.evaluate(() => {
      document.getElementById('hud').hidden = true
      game.wardrobe.wearSet('forest')
    })
    await still(
      'camp',
      '摇铃抵达营地',
      '花海 · 固定落点',
      '每次进入都从这座营地出发。按 L 或再次使用月光铃，回到出发的位置和朝向。',
      750
    )
    await p.evaluate(() => game.teleport(-672714.7, 1280007.35, 0.441, -0.029))
    await still(
      'far',
      '远处的草浪',
      '花海 · 远行',
      '越过一片片草地，花海仍会延伸。按 G 能看到营地方向和距离。'
    )
    await p.evaluate(() => game.camp())
    for (let i = 0; i < 3; i++) {
      const id = await p.evaluate(() => {
        const a = game.build.actions
          .filter((a) => a.id.startsWith('jelly') && !game.wonders.hasHeard(a.id))
          .sort((a, b) => Math.hypot(a.x - 8, a.z - 8) - Math.hypot(b.x - 8, b.z - 8))[0]
        game.teleport(a.x + game.field.ox, a.z + game.field.oz + 1.49, 0, -0.023)
        return a.id
      })
      await wait((id) => game.near()?.id === id, id)
      await key('e')
    }
    await wait(() => game.pack.seen.has('choir'))
    await p.evaluate(() => {
      game.wardrobe.wearSet('tide')
      game.teleport(7.77, 11.34, 0, 0.12)
    })
    await wait(() => game.near()?.id === 'benchcamp')
    await key('e')
    await p.evaluate(() => {
      game.yaw = 0
      game.pitch = 0.124
      game.wonders.bench = 5.92
    })
    await wait(() => game.pack.seen.has('aurora'))
    await p.evaluate(() => (game.wonders.whaleAt = game.time - 10.5))
    await still(
      'whale',
      '长夜里的鲸',
      '花海 · 隐藏的天空',
      '在营地边坐一会儿，星鲸就会从极光下游过。仔细听，花海里还有别的声音。',
      411,
      true
    )
    assert.deepEqual(errors, [])
    return frames
  } finally {
    await browser?.close()
    await server.close()
  }
}
