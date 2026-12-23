export const emotes = {
  wave: ['挥挥手', 1.55],
  spin: ['星光转圈', 1.4],
  soar: ['元气跳', 1.18],
  heart: ['送你爱心', 1.95],
  bow: ['鞠躬', 1.82],
  cheer: ['欢呼雀跃', 1.8],
  laugh: ['捧腹大笑', 2.38],
  kowtow: ['磕头', 2.65],
  punch: ['出拳', 1.16],
  shy: ['害羞捂脸', 2.34],
} as const
export type Emote = keyof typeof emotes
export type Clip = { kind: Emote; at: number }
export const isEmote = (kind: unknown): kind is Emote =>
  typeof kind === 'string' && Object.hasOwn(emotes, kind)
export function progress(clip: Clip | undefined, now: number) {
  if (!clip) return 0
  const t = (now - clip.at) / (emotes[clip.kind][1] * 1000)
  return t >= 0 && t < 1 ? t : 0
}
