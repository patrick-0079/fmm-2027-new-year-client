import { physicalKey, type Binding, type Keymap } from '../../../src/core/bindings.ts'

// Room offers can also appear while browsing a different game's lobby.
export const acceptInvite: Binding = {
  id: 'acceptInvite',
  group: '联机',
  name: '接受房间邀请或雪球约战',
  code: 'Digit0',
  contexts: ['play', 'camera', 'lobby', 'mahjong', 'doudizhu', 'property'],
}

export function acceptsInviteKey(keys: Keymap, event: KeyboardEvent) {
  return (
    !event.defaultPrevented &&
    !event.repeat &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.isComposing &&
    event.keyCode !== 229 &&
    keys.command(physicalKey(event)) === acceptInvite.code
  )
}
