export function load(key: string, fallback = '') {
  try {
    return localStorage.getItem('fufu2027.' + key) ?? fallback
  } catch {
    return fallback
  }
}
export function save(key: string, value: string) {
  try {
    localStorage.setItem('fufu2027.' + key, value)
    return true
  } catch {
    return false
  }
}
