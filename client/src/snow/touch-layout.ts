import { touchArea, type TouchScene } from '../../../src/touch-layout.ts'

// The editor is available in the garden before a battle HUD exists.
export const snowTouch: TouchScene = {
  id: 'snow',
  title: '雪球对战',
  frame() {
    const area = touchArea()
    // On compact screens the arena toolbar occupies a second row.
    const top = Math.max(0, 132 - area.y)
    area.y += top
    area.h -= top
    const right = innerWidth * 0.94,
      bottom = innerHeight * 0.94
    const button = (id: string, name: string, icon: string, offset: number, w: number) => ({
      id,
      name,
      icon,
      x: right - offset - w,
      y: bottom - w,
      w,
      h: w,
    })
    return {
      area,
      reserved: [],
      keys: [
        { id: 'stick', name: '摇杆', stick: true, x: innerWidth * 0.06, y: bottom - 112, w: 112, h: 112 },
        button('sneak', '潜行', 'crouch', 162, 58),
        button('jump', '跳跃', 'up', 92, 58),
        button('shot', '投掷', 'snowball', 0, 80),
      ],
    }
  },
}
