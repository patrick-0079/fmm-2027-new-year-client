import * as opaque from '@serenity-kit/opaque'

export const ready = opaque.ready
export const keyStretching = { 'argon2id-custom': { memory: 19456, iterations: 2, parallelism: 1 } }
export const failMessage = '账号或密码错误'

export async function identifier(account: string) {
  const bytes = new TextEncoder().encode('fmm:login:' + account.toLowerCase())
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('')
}

// Only the login page needs the OPAQUE client. The server provisions records
// in the local account script. No registration function is exposed over HTTP.
export async function loginProof(account: string, password: string) {
  await ready
  const { clientLoginState, startLoginRequest } = opaque.client.startLogin({ password })
  return {
    request: { user: await identifier(account), request: startLoginRequest },
    finish(response: string) {
      const result = opaque.client.finishLogin({
        clientLoginState,
        loginResponse: response,
        password,
        keyStretching,
      })
      if (!result) throw Error(failMessage)
      return result.finishLoginRequest
    },
  }
}
