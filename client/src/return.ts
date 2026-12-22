import { logout } from './api.ts'
let leaving = false
export async function returnSolo() {
  if (leaving) return
  leaving = true
  const revoke = logout()
  // Give the browser time to complete the cross-origin preflight and logout.
  // A missing server must never block the local game.
  if (revoke) await Promise.race([revoke, new Promise((resolve) => setTimeout(resolve, 800))])
  window.frameElement?.dispatchEvent(new Event('fmm:leave'))
}
