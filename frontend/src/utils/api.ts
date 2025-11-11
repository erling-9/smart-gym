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
  const { data } = await api.post(url, body)
  return data
}

