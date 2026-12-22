import { fairTalk } from './fair.ts'
import { clues } from './wonders.ts'
import { secrets } from './inventory.ts'
import { paint } from './icons.ts'
import { byId } from './input.ts'
import { pieces } from './bell.ts'
import type { Game } from './game.ts'
import type { Action } from './blocks.ts'

export function load(key: string, fallback = '') {
  try {
    return localStorage.getItem('fufu2027.' + key) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem('fufu2027.' + key, value)
    return true
  } catch {
    return false
  }
}

const stamps = [
  ['fox', 'fox', '晚安爪印', '小屋地毯'],
  ['balloons', 'balloons', '绵云气球', '气球摊'],
  ['sparks', 'firework', '掌心星火', '小溪西岸'],
  ['post', 'letter', '元旦邮戳', '新年邮局'],
  ['bell', 'moon', '新年钟声', '小镇钟楼'],
  ['baker', 'cake', '第一块蛋糕', '烘焙屋'],
  ['water', 'flower', '迎春花开', '园丁的苗圃'],
  ['apple', 'heart', '平安果', '石桥东岸'],
  ['tree', 'book', '勇气心愿', '古树南边'],
  ['wreath', 'flower', '七色花环', '花海七色花丛'],
  ['camp', 'firework', '围炉夜话', '花海营地'],
  ['moon', 'moon', '月下新愿', '月牙亭'],
]
export function journal() {
  const found = new Set(
    load('stamps')
      .split(',')
      .filter((id) => stamps.some(([key]) => key === id))
  )
  function draw() {
    const container = byId('collection')
    container.replaceChildren()
    byId('count').textContent = found.size + ' / ' + stamps.length
    for (const [key, icon, name, spot] of stamps) {
      const item = document.createElement('div')
      item.className = 'stamp' + (found.has(key) ? '' : ' lock')
      item.innerHTML =
        '<i></i><strong>' + name + '</strong><small>' + (found.has(key) ? '已收集' : spot) + '</small>'
      paint(item.querySelector('i')!, icon)
      container.append(item)
    }
    byId('note').textContent =
      found.size === stamps.length
        ? '十二枚印章都齐了。愿你新的一年，每一天都有值得记下的小事。'
        : '印章保存在这台设备上。到零点时，无论你在哪里，烟花都会准时绽放。'
  }
  draw()
  return (id: string) => {
    const stamp = stamps.find((row) => row[0] === id)
    if (stamp && !found.has(id)) {
      found.add(id)
      save('stamps', [...found].join(','))
      draw()
      return found.size === stamps.length ? '十二枚印章全部收齐！' : '收下印章 · ' + stamp[2]
    }
    return ''
  }
}
export function drawSecrets(g: Game) {
  byId('secret-count').textContent = g.pack.seen.size + ' / ' + secrets.length
  const list = byId('secrets')
  list.replaceChildren()
  for (const key of secrets) {
    const [title, hint, line, icon] = clues[key]
    const known = g.pack.seen.has(key)
    const row = document.createElement('div')
    row.className = known ? 'found' : ''
    row.innerHTML =
      '<i></i><p><strong>' + (known ? title : '未发现') + '</strong>' + (known ? line : hint) + '</p>'
    paint(row.querySelector('i')!, known ? icon : 'moon')
    list.append(row)
  }
}
export function interact(game: Game, a: Action): [string, string, string] | undefined {
  const id = a.id
  if (game.seated) {
    game.stand()
    return
  }
  if (id === 'bed' || id.startsWith('seat') || id.startsWith('bench')) {
    game.sit(a)
    return
  }
  game.wave = 0.838
  const part = pieces.find((p) => p.id === id)
  if (part) {
    game.pieces.add(part.id)
    save('pieces', [...game.pieces].join(','))
    if (game.ready)
      return [
        '月光铃',
        '最后一件信物扣好了。按 L 或点左上角的月光铃，去花海走走吧。再摇一次，就会回到这里。',
        'bell',
      ]
    return [
      part.name,
      '收进了行囊。还差 ' + (pieces.length - game.pieces.size) + ' 件信物就能做出月光铃。',
      part.icon,
    ]
  }
  const m = game.motion
  m.trigger(id)
  const n = m.state.count(id)
  const stall = fairTalk(game, a, n)
  if (stall) return stall
  if (id.startsWith('snow'))
    return [
      '雪人',
      '围巾换成了' + ['莓果红', '薄荷绿', '薰衣草紫', '橘子黄'][n % 4] + '。再试一条吧。',
      'heart',
    ]
  if (id.startsWith('jelly')) return ['浮光水母', '它在风里停了一会儿，慢慢飘高了。', 'moon']
  if (id.startsWith('lamb')) return ['小绵羊', '耳朵轻轻动了动。咩——', 'heart']
  switch (id) {
    case 'fox':
      game.pet = 2.76
      return ['粉狐狸', '它把鼻尖埋进尾巴，又悄悄把耳朵送到了你手心。', 'fox']
    case 'rabbit':
      return [
        '棉糖',
        n % 2
          ? '我把最圆的气球留给你啦。去柜台挑一个颜色吧！'
          : '西边栈道尽头的月牙亭亮起来了。想去更远的花海，记得找齐月光铃的三件信物。',
        'rabbit',
      ]
    case 'bear':
      return [
        '栗子',
        n % 2
          ? '过了这座桥，一直往东就到勇气花园。找找挂满心愿签的大树吧。'
          : '木桥南边有一小摊仙女棒，我给你留了一支。',
        'bear',
      ]
    case 'balloons':
      game.balloon = game.balloon >= 3 ? -1 : game.balloon + 1
      return [
        '气球摊',
        game.balloon < 0
          ? '气球已经系回柜台。'
          : '拿到了' + ['草莓粉', '晴空蓝', '丁香紫', '蜂蜜黄'][game.balloon] + '气球。再按一次可以换色。',
        'balloons',
      ]
    case 'sparks':
      game.ignite()
      return ['花园烟花摊', '手心里也能开花。按 B 打开背包，里面的烟花想放多少就放多少。', 'firework']
    case 'pyro':
      return [
        '焰火铺',
        '想看空中落雪，就放六角冰花。喜欢热闹的话，把双喜盘炮和流光风车摆在一起试试。',
        'firework',
      ]
    case 'memory':
      return ['阁楼日历', '第一页画着一颗小星星，背后写着「去年的最后一天，也要记得抬头」。', 'book']
    case 'guide':
      return [
        '小蓝',
        '花门南边是小镇，东边过桥是勇气花园。月光铃的三件信物散在这两处和小屋前，按 G 看地图。',
        'book',
      ]
    case 'letter':
      return [
        '致明年的芙芙',
        '希望你记得今天。狐狸睡得好香，杯子里的可可还热着，门外有人在等你一起看烟花。',
        'letter',
      ]
    case 'tv':
      return ['月亮频道', '最后十秒，小电视也会和花园大屏一起倒数。靠近北窗就能在屋里看烟花。', 'moon']
    case 'cake':
      return ['草莓蛋糕', '挑走最上面的一颗草莓。第一口有点酸，第二口全是奶油。', 'cake']
    case 'bunny':
      return ['床头的小兔子', '软乎乎的。它的口袋里藏了一张写着「明年见」的糖纸。', 'rabbit']
    case 'gift':
      game.wardrobe.toggle('clip')
      return [
        '新年礼物',
        game.wardrobe.look.pin === 'clip' ? '星星发饰已放入衣橱，也别在了头发上。' : '星星发饰已收进衣橱。',
        'firework',
      ]
    case 'cinema':
      return [
        '跨年烟花夜',
        '北京时间 1 月 1 日零点，抬头看大屏上方。背包里的烟花随时都能在室外燃放。',
        'firework',
      ]
    case 'postman':
      return [
        '红笺',
        n % 2
          ? '给未来的自己留一句话吧。看到信封招牌了吗？红色的邮筒就在柜台上。'
          : '进钟楼往右转，沿着红毯爬到观景台。上面那口大钟等着你去敲呢。',
        'letter',
      ]
    case 'bell':
      return ['迎新钟楼', '咚——钟声穿过屋顶，越过溪水，传到了很远的地方。', 'moon']
    case 'post':
      return ['新年邮局', '贺卡滑进了邮筒。想再读一遍时，翻开手帐就能找到它。', 'letter']
    case 'baker':
      return ['栗栗烘焙屋', '呼，蜡烛熄了。把刚刚许的愿望留给自己吧。', 'cake']
    case 'craft':
      game.wardrobe.toggle('clip')
      return [
        '星饰工坊',
        game.wardrobe.look.pin === 'clip' ? '戴上了金色星星发饰。' : '轻轻摘下了星星。',
        'firework',
      ]
    case 'books':
      return [
        '相册书屋',
        n % 2 ? '第一页是初雪。相纸背后，有人用铅笔描了两行并排的脚印。' : '最后一页空着，留给今年的烟花。',
        'book',
      ]
    case 'florist':
      game.bouquet = !game.bouquet
      return ['青芽花店', game.bouquet ? '抱起了一束冬日雏菊。' : '把花束放回柜台。', 'flower']
    case 'radio':
      return ['晚安电台', '这里是新年特别节目。下一首歌，送给在初雪里慢慢走的你。', 'moon']
    case 'wish':
      return ['心愿喷泉', '叮咚。水面上多了一圈小小的涟漪。', 'heart']
    case 'gardener':
      return [
        '园丁爷爷',
        n % 2
          ? '有些种子要在雪里睡够一觉才肯发芽。给身旁的苗圃浇点水试试。'
          : '大树南边还有一张空白的心愿签。挂上去，来年春天再回来看看。',
        'flower',
      ]
    case 'apple':
      return ['平安果', '苹果落下来了！听，果篮里也有一声轻响。', 'heart']
    case 'water':
      return ['冬日苗圃', '水滴落进泥土，花瓣一朵接一朵地展开了。', 'flower']
    case 'tree':
      return ['许愿古树', '心愿签挂好了。写的是「即使走得慢一点，也一直有出发的勇气」。', 'letter']
    case 'lily':
      return ['勇气之花', '雪地里的一点白，竟然也在发光。', 'flower']
    case 'echo':
      return ['回声石堆', '海螺里有水声，也有三只水母藏在风里的歌。沿浮光走走看。', 'shell']
    case 'camp':
      return [
        '冬日营火',
        n % 2
          ? '火焰安静下来。听说在旁边的长椅上坐久一点，可以等到一位远方的客人。'
          : '新添一根木柴，火星又跳了起来。',
        'firework',
      ]
    case 'wreath':
      game.toggleCrown()
      return ['七色花环', game.wreath ? '把七种颜色编成了一个小小的花环。' : '小心地摘下了花环。', 'flower']
    case 'moon':
      return ['月牙亭', '每一颗升起的小星星，都带走了一个新年愿望。', 'moon']
  }
}
