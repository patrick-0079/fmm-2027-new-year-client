// Each room advertises which activities are enabled.
export const games = [
  { id: 'mahjong', name: '花灯雀舍', genre: '立直麻将', seats: '4 人', shortcut: 'KeyJ' },
  { id: 'doudizhu', name: '花火斗地主', genre: '经典叫分', seats: '3 人', shortcut: 'KeyL' },
  { id: 'snow', name: '雪球大作战', genre: '雪地对战', seats: '1–10 人', shortcut: 'KeyR' },
  { id: 'property', name: '星愿大富翁', genre: '地产棋局', seats: '2–6 人', shortcut: 'KeyI' },
] as const
export type Game = (typeof games)[number]
export type GameId = Game['id']
export type GameList = Partial<Record<GameId, { show(back?: () => void): void }>>
// Resolved action codes, so remaps and newly listed games use the same
// shortcut set when leaving the roster or checking the global pause.
export function opensGame(key: string) {
  return key === 'KeyN' || games.some((game) => game.shortcut === key)
}
export function available(clubs: GameList) {
  return games.filter((game) => clubs[game.id])
}
