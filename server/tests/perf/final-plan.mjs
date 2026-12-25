// Comparable cases exercise the same semantic workload through each
// release's own client codec. Only real releases and loopback are eligible.
export const common = [
  'crowd50',
  'crowd80',
  'scatter50',
  'scatter80',
  'fire50',
  'fire80',
  'rush50',
  'rush80',
  'wardrobe',
  'saves',
  'saves-snow',
  'snow',
  'duel',
  'login',
]
export const games = [
  'mahjong',
  'doudizhu',
  'property',
  'mixed',
  'blend50',
  'blend',
  'mahjong-bots',
  'doudizhu-bots',
  'property-bots',
  'snow-bots',
  'mahjong-watch',
  'doudizhu-watch',
  'property-watch',
  'snow-watch',
  'packed',
  'property-packed',
  'snow-packed',
  'directory',
  'directory-live',
]
// Alternate which release runs first. Each single scenario gets a fresh
// service, database, network namespace, synthetic roster and separate driver.
export function finalPlan() {
  const list = []
  function add(scene, target, rep, seconds, warm) {
    list.push({ id: target + '-' + rep + '-' + scene, scene, target, rep, seconds, warm })
  }
  for (let i = 1; i <= 3; i++) {
    const rotation =
      i === 2 ? [...common].reverse() : i === 3 ? [...common.slice(7), ...common.slice(0, 7)] : common
    for (const scene of rotation) {
      const pair = (common.indexOf(scene) + i) % 2 ? ['live', 'final'] : ['final', 'live']
      for (const target of pair) add(scene, target, i, 60, 12)
    }
    if (i < 3) {
      for (const scene of i === 1 ? games : [...games].reverse()) add(scene, 'final', i, 90, 12)
    }
  }
  add('stable', 'final', 1, 3600, 20)
  return list
}
