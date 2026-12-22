export class ApiError extends Error {
  constructor(
    readonly status: number,
    text: string
  ) {
    super(text)
  }
}

export async function request(path: string, body: object) {
  const response = await fetch('/api/' + path, {
    method: 'POST',
    redirect: 'error',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(path === 'login' ? 10000 : 3500),
  })
  const data = await response.json()
  if (!response.ok) throw new ApiError(response.status, data.error)
  return data
}
