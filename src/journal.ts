import { storageKey } from './host.ts'
export function load(key: string, fallback = '') {
  try {
    return localStorage.getItem(storageKey(key)) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem(storageKey(key), value)
    return true
  } catch {
    return false
  }
}
