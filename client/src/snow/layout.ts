import physics from '../../../protocol/fixtures/snow/rink.json' with { type: 'json' }

export const maps = physics.maps
// One live match per session. Switch geometry and prediction together
// before the first snapshot is processed.
export const rink = { ...physics, ...maps[0] }
export function selectMap(id: number) {
  if (!maps[id]) throw Error('未知雪场')
  Object.assign(rink, maps[id])
}
