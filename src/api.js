let token = ''
export const useToken = (value) => {
  token = value.trim()
}
export const authHeaders = () => (token ? { Authorization: 'Bearer ' + token } : {})
export async function api(path, method = 'GET', body) {
  const headers = authHeaders()
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json'
    body = JSON.stringify(body)
  }
  const r = await fetch('/api' + path, { method, body, headers })
  const data = await r.json()
  if (!r.ok) throw Error(data.error || 'Request failed. Please try again.')
  return data
}
