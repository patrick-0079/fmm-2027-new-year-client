import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { createServer } from 'vite'
import { launch, watch } from '../tests/browser-support.mjs'
import { MIDNIGHT, FLOOR, THIRD, HOUSE_Z } from '../src/rules.ts'
import { isLauncher, objects } from '../src/core/items.ts'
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
    await p.waitForFunction(() => window.game?.worldLoaded)
    const out = 'artifacts/stills/'
    await mkdir(out, { recursive: true })
    const frames = []
    const key = (k) => p.keyboard.press(k)
    const wait = (fn, arg = null) => p.waitForFunction(fn, arg)
    const frame = () =>
      p.evaluate(
        () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
      )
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
    await view(['town', 0, 7.15, 0, 0.378], { first: true, clean: true, time: 26.42 })
    await still('town-show', '钟声与焰火', '迎新小镇 · 钟楼', '零点也可以沿街慢慢走。两旁的挂鞭会依次响起。')
    await view(['courage', 7.9, 5.14, 0.037, 0.414], { first: true, clean: true, time: 41.64 })
    await still('garden-show', '花园夜空', '勇气花园 · 花灯下', '从花灯旁抬头看，焰火也会照亮这里的雪地。')
    await view(['garden', 8.97, 3.784, -0.23, 0.361], { first: true, clean: true, time: 48.2 })
    await still('greeting', '新年快乐', '爱心广场 · 星空贺词', '跨年的第 48 秒，星星在大屏上方写下四个字。')
    await view(['garden', 8.97, 3.784, -0.23, 0.335], { first: true, clean: true, time: 57.88 })
    await still('finale', '金柳迎新', '爱心广场 · 尾声', '一分钟的焰火接近尾声，金色的柳枝从夜空垂下。')
    await view(['town', 0, 0.4, -Math.PI, 0.11], { first: true, clean: true, time: 26.95, hud: true })
    // The previous shot was later in the show. Wait until the new frame has
    // reached the active district before selecting its viewing platform.
    await wait(
      (time) =>
        game.motion.state.wall === time && game.grounded && !document.querySelector('#watch-sky').hidden,
      MIDNIGHT + 26950
    )
    await key('Insert')
    await wait(() => game.gala.active)
    await still(
      'whale-flight',
      '星鲸飞过钟楼',
      '星湾小镇 · 零点观景',
      '倒数十秒起按 Insert 或点烟花观景。离开观景时，角色还站在原来的位置。'
    )
    await key('x')
    await wait(() => !game.gala.active)
    for (const [id, mark, title, place, caption] of [
      ['pantry', '岁末储藏室', '果酱与暖灯', '晚安小屋 · 地下', '顺着木梯下去，灯光照着一整墙果酱。'],
      ['canal', '运河夜市', '沿河逛夜市', '星湾小镇 · 运河', '顺着花灯去找摊位，试试热气腾腾的年夜小吃。'],
      ['theatre', '白鲸大剧院', '请开幕', '星湾小镇 · 剧院', '在台前拉开帷幕，再上楼换到包厢看一场演出。'],
      ['bay', '海湾广场', '海边的新年', '星湾小镇 · 广场', '站在喷泉旁回望小镇，约朋友来拍一张合照。'],
      ['cavern', '地下灯河', '沿灯河往下', '勇气谷 · 瀑布下', '沿着水面上的灯走，石窟深处还藏着莲台。'],
      [
        'park',
        '星轨游乐园',
        '星轨游乐园',
        '星灯山 · 山脚',
        '坐上摩天轮看灯，再乘过山车穿行山谷。按 E 可以提前下车。',
      ],
      ['mine', '流光水晶洞', '矿洞里的光', '旧矿场 · 水晶洞', '坐矿车深入矿洞，转动棱镜让光路接通。'],
      ['sea', '玻璃海廊', '在海底散步', '潮汐湾 · 海面下', '沿玻璃海廊穿过鱼群，再去看珊瑚和水母。'],
      ['sky', '浮鲸空港', '从云上启航', '潮汐湾 · 云岛', '爬上登云长阶，在空港乘坐飞艇。'],
      [
        'story',
        '灯火小屋',
        '跳进一本书',
        '相册书屋 · 立体书',
        '靠近立体书按两次 E，先捡起来，再翻开第一页。',
      ],
      [
        'paper',
        '树梢乐园',
        '纸上的树梢',
        '梦境之书 · 第二章',
        '把信纸折成台阶，爬到树梢找一颗星星。红书签会记住这一页。',
      ],
    ]) {
      await view(mark, { first: true, clean: true, time: -2500 })
      await still(id, title, place, caption)
    }
    await view('海湾广场', { hud: true })
    await key('End')
    await p.waitForSelector('#passport:visible')
    await still(
      'passport',
      '星湾游园册',
      '随身物品 · 合成',
      '每章集齐三件藏品，完成三项挑战。转动铜环对齐三颗星，就能亲手装好一件玩具。'
    )
    await key('x')
    await p.waitForSelector('#passport', { state: 'hidden' })
    await view('花拱门', { hud: true })
    await still(
      'entry',
      '从花拱门出发',
      '初雪花园 · 夜晚',
      'WASD 移动，方向键环顾，V 切换视角，~ 锁定或释放鼠标。按 / 查看完整按键。'
    )
    await key('b')
    await p.waitForSelector('#backpack:visible')
    await still(
      'bag',
      '旅行背包',
      '初雪花园 · 整理行囊',
      '按 B 打开背包，方向键选格，空格拿起或放下。按 Y 可直接进入衣橱。'
    )
    await key('PageDown')
    await still(
      'bag-2',
      '灯市与爆竹',
      '旅行背包 · 第二页',
      '用 PageDown 和 PageUp 翻页。点亮一盏灯再切到其他物品，提灯会移到左手。'
    )
    await key('PageUp')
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
    await key('x')
    await p.waitForSelector('#backpack:visible')
    await key('x')
    await p.waitForSelector('#panel', { state: 'hidden' })
    await view(['garden', 0, 10, 0, 1.06], { suit: 'nova', slot: 1 })
    await key('q')
    await wait(() => game.toys.active.length > 0)
    await p.evaluate(() => (game.toys.active[0].age = 2.606))
    await still(
      'heart',
      '亲手点燃烟花',
      '初雪花园 · 双层爱心',
      '选中烟花，在空地上按右键或 Q 放下。点火后记得抬头看。',
      172
    )
    await view(['garden', 0, 11.09, 0, -0.195], { first: true, suit: 'spring', slot: 3 })
    await key('q')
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
      ['willow', '鎏金垂柳', '抬头等一等，金色的柳枝会慢慢垂落。', 1.14, 3.24],
      ['frost', '六角冰花', '冰蓝色的光沿着六条晶枝展开，在枝尖碎成星点。', 1.14, 2.6],
      ['peony', '锦绣牡丹', '金色花蕊外，紫色和红色的花瓣一层层散开。', 1.14, 2.6],
      ['saturn', '星环漫游', '一圈金色的星环，斜斜绕着冰蓝色的星球。', 1.14, 2.59],
      ['butterfly', '流萤蝶梦', '一对粉色和薄荷色的翅膀在夜空中舒展。', 1.14, 2.58],
      ['digits', '你好 2027', '点火后留在发射点后面，仰头看看今年的数字。', 1.14, 2.55],
      ...[
        ['bluewhale', 1.14, 4.98],
        ['medusa', 1.14, 5.1],
        ['airmail', 1.14, 6.64],
        ['lucky', 1.14, 5.67],
        ['chime', 1.14, 4.27],
        ['nebula', 1.14, 3.96],
        ['milkfrog', -0.15, 5.79],
        ['express', -0.26, 3.31],
        ['lion', -0.047, 2.21],
        ['pawprint', -0.239, 3.16],
        ['wishlamp', 0.18, 3.12],
        ['mic', 0.42, 0.77],
        ['foxwand', 0.39, 0.85],
        ['tidefan', 0.44, 0.81],
        ['snap', -0.28, 0.115],
        ['treasure', 0.465, 0.87],
        ['doublekick', 0.91, 1.24],
        ['bamboo', -0.149, 1.52],
        ['plumfire', -0.411, 1.15],
        ['rattler', -0.413, 0.987],
        ['salute', 0.515, 1.786],
      ].map(([id, pitch, age]) => [id, objects[id][0], objects[id][1], pitch, age]),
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
      // Launch from the new camera ray after the first rendered frame.
      await frame()
      await key('q')
      await wait((id) => game.toys.active[0]?.id === id, id)
      const hand = isLauncher(id)
      if (hand) await wait(() => game.toys.active[0]?.stage === 1)
      await p.evaluate((age) => (game.toys.active[0].age = age), age)
      await still(
        id,
        title,
        '初雪花园 · ' + (hand ? '手持发射' : pitch > 1 ? '高空礼花' : '雪地焰火'),
        description.replace(/^[^·]{2,5} · /, ''),
        95
      )
      await p.evaluate((slot) => game.pack.swap(0, slot), slot)
    }
    const equip = async (id) => {
      await p.evaluate((id) => game.pack.equip(id), id)
      await frame()
    }
    await view(['garden', 0, 11.09, 0, 0.319], { first: true })
    await equip('crackers')
    await wait(() => game.toys.site?.clear)
    await key('q')
    await wait(() => game.toys.active[0]?.waiting)
    await key('e')
    await wait(() => game.toys.active[0]?.age > 0.61)
    await p.evaluate(() => {
      game.hideActor = true
      game.pitch = 0.165
    })
    await still(
      'hanging',
      '檐下挂鞭',
      '初雪花园 · 花拱门',
      '对准墙面或横梁下方，按 Q 挂鞭，再用左键或 E 点火。',
      155
    )
    await view('花拱门', { first: true, clean: true })
    await equip('skywriter')
    const points = [
      [0.416, 0.22],
      [0.719, 0.172],
      [0.732, -0.137],
      [0.394, -0.234],
    ]
    for (const [i, point] of points.entries()) {
      await p.evaluate(([pitch, yaw]) => {
        game.pitch = pitch
        game.yaw = yaw
      }, point)
      await frame()
      await key('q')
      await wait((i) => game.toys.active[i]?.stroke?.index === i, i)
    }
    await p.evaluate(() => {
      game.yaw = 0
      game.pitch = 0.553
    })
    await still(
      'skywriter',
      objects.skywriter[0],
      '初雪花园 · 手持发射',
      objects.skywriter[1].split(' · ')[1],
      516
    )
    await view('花拱门', { first: true })
    await equip('koi')
    await key('q')
    await equip('sparkler')
    await key('q')
    await wait(() => game.spark > 0 && game.hero.wandFirst.visible && game.details.count > 30)
    await still(
      'sparkler',
      '仙女棒与锦鲤灯',
      '初雪花园 · 手持视角',
      '点亮锦鲤灯后换到仙女棒。按 Q 点燃，朝空中挥一挥，拖出一串金色火星。',
      704
    )
    await equip('koi')
    await key('q')
    await view('花拱门', { hud: true, time: -20620, suit: 'spring', first: true })
    const cameraSlot = await p.evaluate(() => game.pack.slots.indexOf('camera'))
    await key('p')
    await wait(() => game.hero.toolFirst.visible && game.pack.hand === 'camera')
    await still(
      'camera',
      '雪夜取景',
      '照相机 · 第一人称',
      '按 P 拿出相机，按 Q 拍照。保存的照片里不会出现取景框和第一人称手臂。'
    )
    await key('q')
    await p.waitForSelector('#last-shot:visible')
    await key('t')
    await wait(() => game.selfie && game.hero.root.visible)
    await p.waitForTimeout(500)
    await key('q')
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
    await p.waitForSelector('#tripod[aria-pressed=true]')
    await p.evaluate(() => {
      document.querySelector('#tip').hidden = true
    })
    await still(
      'tripod',
      '三脚架合影',
      '照相机 · 支架取景',
      '按 U 架好相机，方向键调整取景。用 WASD 走进画面，按 Q 拍照，按 T 切换机位。'
    )
    await key('q')
    await p.waitForSelector('#last-shot:visible')
    await key('u')
    await p.evaluate((source) => game.pack.swap(game.pack.slots.indexOf('camera'), source), cameraSlot)
    for (const [id, title, place, description, pose] of [
      [
        'range',
        '飞雪穿环',
        '初雪花园',
        '从取球台领一捧雪，退到金圈，瞄准远近高低不同的三个环心投掷。',
        ['garden', -3.273, -6.12, 1.624, 0.113],
      ],
      [
        'musicbox',
        '雪兔八音盒',
        '晚安小屋 · 三楼',
        '走到三楼北窗，按 E 拧动发条，听一首小小的圆舞曲。',
        ['garden', -6.03, HOUSE_Z - 9.522, 0, -0.233, FLOOR + THIRD],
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
        '五色风铃',
        '勇气花园',
        '走进弧形的五色风铃阵，按 E 敲响身边的风铃，也能从远处用雪球演奏。',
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
        await p.evaluate((id) => game.session.dispatch({ type: 'interact', zone: game.zone, target: id }), id)
      await still(id, title, place, description, id === 'fortune' ? 1187 : 741)
    }
    await view(['garden', 0, -5.418, 0, 0.342], { first: true, clean: true })
    await p.evaluate(() => game.play.act(game.play.catalog.target('photoLights')))
    await still(
      'family',
      '团圆合照广场',
      '晚安小屋 · 门前',
      '踩着广场上的金星排好队，到两侧看台附近点亮合影灯。'
    )
    await view(['town', 14.04, -10.216, 0.598, 0.237], { first: true, clean: true })
    await still(
      'course',
      '雪夜踏星',
      '迎新小镇 · 钟楼前',
      '踩上第一颗星开始计时。转身、起跳，落到下一只礼盒上。'
    )
    await view('借景寻星 · 朝霞', { first: true, hud: true })
    await key('p')
    await wait(() => game.focus.held > 0)
    await still(
      'alignment',
      '借景寻星',
      '勇气花园 · 朝霞',
      '沿着雪地脚印调整机位，透过光环瞄准星星，稳住片刻唤醒花灯。',
      90
    )
    await wait(() => game.motion.state.count('lightDawn') === 1)
    for (const lamp of ['暖阳', '月色']) {
      await view('借景寻星 · ' + lamp, { first: true })
      await p.evaluate(() => game.pack.equip('camera'))
      await wait((key) => game.motion.state.count(key) > 0, lamp === '暖阳' ? 'lightSun' : 'lightDusk')
    }
    await view(['courage', -8.992, 9.132, -0.294, 0.527], { first: true, clean: true })
    await wait(() => game.motion.state.age('bloom') > 3.62)
    await still(
      'cascade',
      '花灯与星河',
      '勇气花园 · 观星台',
      '点亮三盏花灯，三色星光在古树下汇成一条小小的星河。',
      101
    )
    await view(['garden', 7.029, 1.696, -0.513, 0.221], { first: true, clean: true, time: -7.1 })
    await still(
      'screen',
      '最后十秒',
      '露天放映场 · 矢量大屏',
      '元旦海报、最后十秒和新年祝福各有一幅画面。屋里的粉色电视也会同步倒数。'
    )
    await view(['garden', 0.055, HOUSE_Z - 1.46, 0, 0.148], { first: true, clean: true })
    await still(
      'parlour',
      '壁炉旁的热可可',
      '晚安小屋 · 一楼',
      '客厅中央挑空，火光照着方格沙发。走到窗前，可以从屋里看烟花。'
    )
    await view(['garden', -1.13, HOUSE_Z - 2.756, 0.013, -0.421], { first: true, suit: 'ember' })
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
      '二层只留墙上的画。沿回廊走到另一头，那里有通向三楼的楼梯。'
    )
    await view('星光卧室', { first: true, clean: true })
    await still('room', '星光卧室', '晚安小屋 · 三楼', '床边能坐下来歇脚。离开时按移动键或再次互动起身。')
    await view('二楼画廊', { first: true, clean: true })
    await still('gallery', '雪夜画廊', '晚安小屋 · 二楼', '挑空两侧是宽敞的走廊，四周的画框里有熟悉的景色。')
    await view(['garden', -0.244, HOUSE_Z - 5.954, 1.531, 0.187, FLOOR + THIRD], { first: true, clean: true })
    await p.evaluate(() => game.play.act(game.play.catalog.target('projector')))
    await still(
      'ceiling',
      '三楼的星空灯',
      '晚安小屋 · 三楼',
      '在床边按 E 打开星空灯，抬头看星座在屋梁间流动。',
      1253
    )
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
    await view(['town', -10.132, -5.42, 1.011, 0.075], { first: true, clean: true })
    await still(
      'shops',
      '雪街上的橱窗',
      '迎新小镇 · 店铺',
      '店铺都能走进去。在新年邮局写一张本地贺卡，之后可以在手帐重读。'
    )
    await view(['town', -21.516, -14.31, Math.PI / 2, 0.052], { first: true, clean: true })
    await still(
      'inside',
      '等候投递的信',
      '迎新小镇 · 邮局',
      '靠近柜台按 E，写下给新年的话。挑好邮票后，就能把贺卡留在这台设备上。'
    )
    for (const [id, title, shop, caption] of [
      ['oven', '栗子烤炉', '栗栗烘焙屋', '等面包鼓起来、灯亮了，再按 E 取出。'],
      ['trailGuide', '礼盒沙盘', '星饰工坊', '跟着沙盘上的星光看路线，去店外的钟楼方向找第一颗星。'],
      ['popup', '雪国立体书', '相册书屋', '故事从一间雪屋开始。再按 E，下一页会立起一棵小树。'],
      ['loom', '织花机', '初雪衣坊', '按 E 推动织梭，在织布机上换一匹花布。'],
    ]) {
      const pose = await p.evaluate((id) => {
        const a = game.play.catalog.target(id)
        return [a.x + Math.sin(a.angle) * 2.856, a.z + Math.cos(a.angle) * 2.856, a.angle, 0.061, 0.07]
      }, id)
      await view('许愿喷泉', { first: true, clean: true })
      await p.evaluate(
        ({ pose, id }) => {
          game.teleport(...pose)
          game.play.act(game.play.catalog.target(id))
        },
        { pose, id }
      )
      await still(id, title, shop, caption, id === 'oven' ? 2869 : 839)
    }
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
    await key('o')
    await p.waitForSelector('#options:visible')
    await still(
      'settings',
      '画面与声音',
      '本机调试版 · 游戏设置',
      '按 O 打开设置。用上下键选择，左右键调节。按 Tab 切换焦点，Enter 确认。'
    )
    await key('/')
    await p.waitForSelector('#key-page:visible')
    await still(
      'keys',
      '按键指南',
      '本机调试版 · 快捷键',
      '按 / 查看按键指南，按 X 返回上一级。长面板可以用 Page Up 和 Page Down 翻页。'
    )
    await key('x')
    await p.waitForSelector('#options:visible')
    await key('x')
    await p.waitForSelector('#panel', { state: 'hidden' })
    await key('F3')
    await wait(() => document.getElementById('stats').textContent.includes('8/8'))
    await still(
      'debug',
      '验收调试',
      '本机调试版 · F3',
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
    await equip('moonbell')
    await key('q')
    await wait(() => game.away && !document.getElementById('crossfade').classList.contains('active'))
    await p.evaluate(() => {
      document.getElementById('hud').hidden = true
      game.wardrobe.wearSet('forest')
    })
    await still(
      'camp',
      '摇铃抵达营地',
      '花海 · 固定落点',
      '每次进入都从这座营地出发。拿着月光铃再按 Q，就能回到出发的位置和朝向。',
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
