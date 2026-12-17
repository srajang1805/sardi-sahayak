import { mockApi, type Api } from './mock'
import { remoteApi } from './remote'

/**
 * The screens talk to this object only. By default it is the client for the server at /api
 * (Postgres on Amplify), so every device shares one night. VITE_API=mock runs the same rules
 * in this browser alone, with no server.
 */
export const useMock = import.meta.env.VITE_API === 'mock'
export const api: Api = useMock ? mockApi : remoteApi

/** The control room PIN, when the server asks for one. The mock never does. */
export const controlPin = useMock ? null : remoteApi.pin
export { landmarkById } from './mock'
