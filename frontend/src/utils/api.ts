import axios from 'axios'

const api = axios.create({ baseURL: import.meta.env.VITE_API_BASE || '' })

api.interceptors.response.use(
  (resp) => resp,
  (error) => {
    console.error('API Error:', error)
    return Promise.reject(error)
  }
)

export async function get(url: string, params?: any) {
  const { data } = await api.get(url, { params })
  return data
}

export async function getSummary(url: string, params?: any) {
  const { data } = await api.get(url, { params })
  return data
}

export async function post(url: string, body?: any) {
  console.log('[API] POST request:', url, body)
  try {
    const { data } = await api.post(url, body)
    console.log('[API] POST response:', data)
    return data
  } catch (error: any) {
    console.error('[API] POST error:', error?.response?.data || error?.message)
    throw error
  }
}

