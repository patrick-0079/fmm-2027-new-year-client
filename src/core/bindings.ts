// Commands keep their original code internally. Only the input boundary translates
// a physical key. Two commands can share a key if their contexts never overlap.
export type Binding = {
  id: string
  name: string
  code: string
  contexts: string[]
  group: string
}
export function group(
  group: string,
  contexts: string[],
  rows: [string, string, string, ...string[]][]
): Binding[] {
  return rows.map(([id, name, code, ...extra]) => ({
    id,
    name,
    code,
    contexts: [...contexts, ...extra],
    group,
  }))
}
const play = ['play', 'camera']
export const defaults: Binding[] = [
  ...group('移动与视角', play, [
    ['forward', '向前', 'KeyW'],
    ['left', '向左', 'KeyA'],
    ['backward', '向后', 'KeyS'],
    ['right', '向右', 'KeyD'],
    ['run', '按住快跑', 'ShiftLeft'],
    ['jump', '跳跃', 'Space'],
    ['crouch', '切换潜行', 'KeyC'],
    ['holdCrouch', '按住潜行', 'ControlLeft'],
    ['pointer', '锁定或释放鼠标', 'Backquote'],
    ['view', '切换视角', 'KeyV'],
    ['up', '抬头', 'ArrowUp'],
    ['down', '低头', 'ArrowDown'],
    ['lookLeft', '向左看', 'ArrowLeft'],
    ['lookRight', '向右看', 'ArrowRight'],
  ]),
  ...group('互动与界面', play, [
    ['interact', '互动或拾取', 'KeyE'],
    ['wave', '挥手', 'KeyF'],
    ['moreTools', '更多操作', 'Comma'],
    ['card', '查看已写的贺卡', 'Semicolon'],
    ['emotes', '表情动作', 'Period', 'emote-page'],
    ['use', '使用道具或快门', 'KeyQ', 'backpack'],
    ['bag', '背包', 'KeyB', 'backpack'],
    ['closet', '衣橱', 'KeyY', 'backpack', 'wardrobe'],
    ['map', '地图', 'KeyG', 'map-page'],
    ['passport', '游园册', 'End', 'passport'],
    ['playTrinket', '逗一逗纪念玩具', 'Quote'],
    ['keepsake', '使用常用藏品', 'PageUp'],
    ['parade', '召唤星鲸巡游', 'PageDown'],
    ['watchFireworks', '跨年倒数与烟花观景', 'Insert'],
    ['home', '回出生点', 'Home'],
    ['hide', '显示或隐藏界面', 'KeyH'],
    ['audio', '声音', 'KeyM'],
    ['full', '全屏', 'KeyZ'],
    ['settings', '设置', 'KeyO', 'options', 'key-page'],
    ['guide', '按键指南', 'Slash', 'options', 'key-page'],
    ['close', '关闭或返回', 'KeyX', '*'],
  ]),
  ...group('相机', play, [
    ['camera', '拿起或收起相机', 'KeyP', 'photo-page'],
    ['stand', '架设或收起三脚架', 'KeyU'],
    ['photos', '本机相册', 'KeyK', 'photo-page'],
  ]),
  ...group(
    '相机',
    ['camera'],
    [
      ['selfie', '自拍或切换机位', 'KeyT'],
      ['zoomIn', '拉近', 'Equal'],
      ['zoomOut', '拉远', 'Minus'],
    ]
  ),
  ...group(
    '相册',
    ['photo-page'],
    [
      ['previous', '上一张', 'ArrowLeft'],
      ['next', '下一张', 'ArrowRight'],
      ['download', '下载照片', 'KeyS'],
      ['delete', '删除照片', 'Delete'],
    ]
  ),
  ...group(
    '背包',
    ['backpack'],
    [
      ['pick', '拿起或放下物品', 'Space'],
      ['rotateLeft', '预览向左转', 'KeyA'],
      ['rotateRight', '预览向右转', 'KeyD'],
      ['slotUp', '选择上一行', 'ArrowUp'],
      ['slotDown', '选择下一行', 'ArrowDown'],
      ['slotLeft', '选择左格', 'ArrowLeft'],
      ['slotRight', '选择右格', 'ArrowRight'],
    ]
  ),
  ...group('快捷栏', play, [
    ['previousSlot', '上一格', 'BracketLeft'],
    ['nextSlot', '下一格', 'BracketRight'],
    ...Array.from({ length: 9 }, (_, i): [string, string, string, string] => [
      'slot' + (i + 1),
      '快捷格 ' + (i + 1),
      'Digit' + (i + 1),
      'backpack',
    ]),
  ]),
]

const names: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  ShiftLeft: 'Shift',
  ControlLeft: 'Ctrl',
  Space: '空格',
  Backquote: '~',
  Slash: '/',
  Minus: '−',
  Equal: '+',
  BracketLeft: '[',
  BracketRight: ']',
  Comma: ',',
  Period: '.',
  Semicolon: ';',
  Quote: "'",
  Backslash: '\\',
  Delete: 'Del',
  PageUp: 'PgUp',
  PageDown: 'PgDn',
  Insert: 'Ins',
  'Control+Enter': 'Ctrl+Enter',
  'Shift+Enter': 'Shift+↵',
}
export const label = (code: string) => names[code] ?? code.replace(/^(Key|Digit)/, '')
export const aria = (code: string) =>
  code === 'ControlLeft'
    ? 'Control'
    : code === 'ShiftLeft'
      ? 'Shift'
      : code === 'Space' || code.startsWith('Arrow') || code === 'Delete'
        ? code
        : code === 'Equal'
          ? '='
          : code === 'Minus'
            ? '-'
            : code === 'Backquote'
              ? '`'
              : label(code)
export function physicalKey(e: { code: string; key: string }) {
  if (e.key === '~' || e.key === '～' || e.key === '`') return 'Backquote'
  if (e.code === 'NumpadEnter') return 'Enter'
  if (e.code === 'NumpadAdd') return 'Equal'
  if (e.code === 'NumpadSubtract') return 'Minus'
  if (e.code === 'ControlRight' || e.key === 'Control') return 'ControlLeft'
  if (e.code === 'ShiftRight') return 'ShiftLeft'
  if (/^Numpad[0-9]$/.test(e.code) && /^[0-9]$/.test(e.key)) return 'Digit' + e.key
  if (e.key === '?' || e.key === '？' || e.key === '/') return 'Slash'
  if (e.code && e.code !== 'Unidentified') return e.code
  if (/^[a-z]$/i.test(e.key)) return 'Key' + e.key.toUpperCase()
  if (/^[0-9]$/.test(e.key)) return 'Digit' + e.key
  const aliases: Record<string, string> = {
    ' ': 'Space',
    '[': 'BracketLeft',
    ']': 'BracketRight',
    Shift: 'ShiftLeft',
    '+': 'Equal',
    '=': 'Equal',
    '-': 'Minus',
  }
  return aliases[e.key] ?? e.key
}

function supported(b: Binding, code: string) {
  if (code === b.code) return true
  if (
    !/^(?:Key[A-Z]|Digit[0-9]|Arrow(?:Up|Down|Left|Right)|Space|Home|End|PageUp|PageDown|Insert|F8|Backquote|BracketLeft|BracketRight|Minus|Equal|Comma|Period|Slash|Backslash|Semicolon|Quote)$/.test(
      code
    )
  )
    return false
  // Standard navigation, typing, wardrobe drawing and stamp selection retain
  // their native/local shortcuts. Don't let a shared action steal them.
  const all = b.contexts.includes('*')
  if ((code === 'PageUp' || code === 'PageDown') && b.contexts.some((c) => c !== 'play' && c !== 'camera'))
    return false
  if (
    (all || b.contexts.includes('wardrobe')) &&
    /^(Key[ABDEQRSVZ]|Digit[1-6]|Arrow.+|Space|Home|End)$/.test(code)
  )
    return false
  if (
    (all || b.contexts.some((c) => c === 'options' || c === 'key-page')) &&
    /^(Arrow.+|Space|Home|End)$/.test(code)
  )
    return false
  if ((all || b.contexts.includes('emote-page')) && /^(Digit[0-9]|Arrow.+)$/.test(code)) return false
  if (b.contexts.includes('backpack') && (code === 'Home' || code === 'End')) return false
  if (code === 'Space' && b.contexts.some((c) => !['play', 'camera', 'backpack', 'fight'].includes(c)))
    return false
  return true
}
function shared(a: Binding, b: Binding) {
  return (
    a.contexts.includes('*') || b.contexts.includes('*') || a.contexts.some((c) => b.contexts.includes(c))
  )
}
export class Keymap {
  private overrides = new Map<string, string>()
  private lookup = new Map<string, Map<string, string>>()
  readonly actions: Binding[]
  constructor(actions: Binding[] = defaults, raw?: unknown) {
    this.actions = actions
    // Restore a complete table before validating, so valid swaps also survive a reload.
    if (raw && typeof raw === 'object') {
      for (const b of actions) {
        const code = (raw as Record<string, unknown>)[b.id]
        if (typeof code === 'string' && code !== b.code && supported(b, code)) this.overrides.set(b.id, code)
      }
      // Both End and Quote were valid custom keys before the journal and toys.
      // Move the new action to a free key, preserving the player's old shortcut.
      for (const id of ['passport', 'playTrinket']) {
        const action = actions.find((b) => b.id === id)
        if (!action || this.overrides.has(id)) continue
        const old = this.conflict(action, action.code)
        if (!old) continue
        const free = ['F8', 'Backslash', old.code, ...actions.map((b) => b.code)].find(
          (code) => supported(action, code) && !this.conflict(action, code)
        )
        if (free) this.overrides.set(id, free)
      }
      while (this.overrides.size) {
        const invalid = actions.find((b) => this.overrides.has(b.id) && this.conflict(b, this.key(b)))
        if (!invalid) break
        this.overrides.delete(invalid.id)
      }
    }
  }
  key(b: Binding) {
    return this.overrides.get(b.id) ?? b.code
  }
  private conflict(b: Binding, code: string) {
    return this.actions.find((q) => q !== b && this.key(q) === code && shared(b, q))
  }
  bind(id: string, code: string) {
    const b = this.actions.find((b) => b.id === id)
    if (!b || !supported(b, code)) return '这个键已保留，请换一个键'
    const clash = this.conflict(b, code)
    if (clash) return label(code) + ' 已用于「' + clash.name + '」，请换一个键'
    if (code === b.code) this.overrides.delete(id)
    else this.overrides.set(id, code)
    this.lookup.clear()
    return ''
  }
  reset() {
    this.overrides.clear()
    this.lookup.clear()
  }
  saved() {
    return Object.fromEntries(this.overrides)
  }
  private available(scope: string) {
    return this.actions.filter((b) => b.contexts.includes(scope) || b.contexts.includes('*'))
  }
  code(original: string, scope = 'play') {
    const b = this.available(scope).find((b) => b.code === original)
    return b ? this.key(b) : original
  }
  command(physical: string, scope = 'play') {
    let commands = this.lookup.get(scope)
    if (!commands) {
      const active = this.available(scope)
      commands = new Map()
      for (const b of active) commands.set(b.code, '')
      for (const b of active) commands.set(this.key(b), b.code)
      this.lookup.set(scope, commands)
    }
    return commands.get(physical) ?? physical
  }
}
