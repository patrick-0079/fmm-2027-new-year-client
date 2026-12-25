import { zoneKeys } from '../src/rules.ts'
import type { PackIndex } from '../src/pack-format.ts'

const site = process.env.FMM_SITE_ORIGIN || 'https://garden.example.invalid'
export const sites = {
  main: site,
  preview: process.env.FMM_PREVIEW_ORIGIN || 'https://preview.' + new URL(site).hostname,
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
