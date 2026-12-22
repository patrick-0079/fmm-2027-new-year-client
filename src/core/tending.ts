import { automata, type Automaton } from './items.ts'
import { hangable } from './hanging.ts'
import type { Toy } from './flight.ts'

export const tendables = [...hangable, ...automata.filter((id) => id !== 'wishlamp')] as const
export type Tendable = (typeof tendables)[number]
export const isTendable = (id: unknown): id is Tendable => (tendables as readonly unknown[]).includes(id)
export const reachFor = (hanging: boolean) => (hanging ? 5.82 : 4.69)
export type Offering = 'tap' | 'snowball' | 'mic' | 'foxwand' | 'spark'
export type Response = { taps: number; lastTap: number; sang: boolean }
export function freshResponse(): Response {
  return { taps: 0, lastTap: -10, sang: false }
}
export function canTend(id: Automaton, age: number, { taps, lastTap }: Response) {
  const max = id === 'milkfrog' ? 1 : id === 'lion' ? 2 : 3
  const until = id === 'milkfrog' ? 4.69 : id === 'lion' ? 6.72 : 8.37
  return id !== 'wishlamp' && taps < max && age < until && age - lastTap > 0.245
}
export function respond(id: Automaton, age: number, state: Response, via: Offering) {
  if (!canTend(id, age, state)) return
  const sang = id === 'milkfrog' && (via === 'mic' || via === 'tap')
  const taps = via === 'foxwand' && id === 'pawprint' ? 3 : state.taps + 1
  return { lastTap: age, sang, taps }
}
export function offering(id: Toy): Offering {
  return id === 'mic' || id === 'snowball' || id === 'foxwand' ? id : 'spark'
}
