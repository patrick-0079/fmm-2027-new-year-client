import { clues } from './wonders.ts'
import { secrets } from './inventory.ts'
import { paint } from './icons.ts'
import { byId } from './input.ts'
import type { Game } from './game.ts'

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
