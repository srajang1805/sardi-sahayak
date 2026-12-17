import { mockApi } from './mock'

/**
 * The screens talk to this object only. Today it is the in-browser mock; when the AWS
 * backend is deployed, an HTTP client with the same methods (calling API Gateway at
 * VITE_API_URL) replaces it here and nothing in the screens changes.
 */
export const api = mockApi
export { landmarkById } from './mock'
