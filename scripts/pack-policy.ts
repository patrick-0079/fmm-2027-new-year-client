import { zoneKeys } from '../src/rules.ts'
import type { PackIndex } from '../src/pack-format.ts'

export const cdn = 'https://cdn.garden.example.invalid/2027-new-year/packs/'
export const sites = {
  main: 'https://garden.example.invalid',
  preview: 'https://garden.example.invalid',
}
export function checkChannel(value: string) {
  if (value !== 'main' && value !== 'preview') throw Error('无效资源通道')
  return value
}
export function owned(channel: string, file: string) {
  checkChannel(channel)
  if (typeof file !== 'string') return false
  const m = /^(main|preview)-([a-z]+)-[a-f0-9]{64}\.pack$/.exec(file)
  return !!m && m[1] === channel && zoneKeys.some((z) => z === m[2])
}
export function releaseFiles(index: PackIndex, channel: string) {
  checkChannel(channel)
  if (index.channel !== channel || index.format !== 1 || Object.keys(index.packs).length !== zoneKeys.length)
    throw Error('资源清单不完整或通道不符')
  return zoneKeys.map((zone) => {
    const p = index.packs[zone]
    if (
      !p ||
      typeof p.hash !== 'string' ||
      !owned(channel, p.file) ||
      p.file !== channel + '-' + zone + '-' + p.hash + '.pack' ||
      !Number.isSafeInteger(p.size) ||
      p.size < 1 ||
      !Number.isSafeInteger(p.raw) ||
      p.raw < 1
    )
      throw Error('资源项无效 ' + zone)
    return p.file
  })
}
export function obsolete(index: PackIndex, channel: string, candidates: string[]) {
  const keep = new Set(releaseFiles(index, channel))
  return candidates.filter((file) => owned(channel, file) && !keep.has(file))
}
