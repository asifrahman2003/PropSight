const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')

export const hasApiBaseUrl = Boolean(API_BASE_URL)

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export const apiRequest = async <ResponseBody>(
  path: string,
  init?: RequestInit,
) => {
  if (!API_BASE_URL) {
    throw new ApiError(0, 'VITE_API_BASE_URL is not configured')
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
    ...init,
  })

  if (!response.ok) {
    const errorMessage = await response.text()
    throw new ApiError(
      response.status,
      errorMessage || `Request failed: ${path}`,
    )
  }

  return response.json() as Promise<ResponseBody>
}
