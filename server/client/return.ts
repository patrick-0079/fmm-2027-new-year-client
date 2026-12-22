// The source can be an independently hosted solo game. We only move back by
// one browser entry, never navigate to a URL supplied in a query string.
export const fromSolo = new URLSearchParams(location.search).get('from') === 'solo'
export function returnSolo() {
  if (fromSolo && history.length > 1) history.back()
  else location.replace('/login')
}
