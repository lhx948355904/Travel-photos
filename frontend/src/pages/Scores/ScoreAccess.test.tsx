// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { HelmetProvider } from 'react-helmet-async'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import request from '../../api/request'
import { useAuthStore } from '../../store/useAuthStore'
import ScoresPage from './index'

const originalAdapter = request.defaults.adapter
const checkLogin = vi.fn()
let host: HTMLDivElement
let root: Root

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true, addListener() {}, removeListener() {} }))
  host = document.createElement('div')
  root = createRoot(host)
  checkLogin.mockReset()
  request.defaults.adapter = async config => {
    const data = config.url === '/admin/scores/capabilities'
      ? await checkLogin(config.headers.Authorization)
      : config.url === '/scores/gallery' ? [] : { items: [], totalPages: 0 }
    return { config, status: 200, statusText: 'OK', headers: {}, data: { code: 0, data } }
  }
})

afterEach(() => {
  act(() => root.unmount())
  useAuthStore.getState().logout()
  request.defaults.adapter = originalAdapter
  vi.unstubAllGlobals()
})

async function openScores() {
  await act(async () => root.render(
    <HelmetProvider>
      <MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScoresPage />
      </MemoryRouter>
    </HelmetProvider>,
  ))
}

it('lets guests read scores without an admin request', async () => {
  await openScores()
  expect(checkLogin).not.toHaveBeenCalled()
  expect(host.querySelector('.score-nav-login')?.textContent).toContain('管理员登录')
  expect(host.querySelector('.stage-add')).toBeNull()
})

it('waits for a successful check before offering any admin actions', async () => {
  useAuthStore.getState().setToken('valid')
  let finish!: (result: { maxImagesPerRecord: number }) => void
  checkLogin.mockReturnValue(new Promise(resolve => { finish = resolve }))
  await openScores()
  expect(checkLogin).toHaveBeenCalledWith('Bearer valid')
  expect(host.textContent).toContain('正在验证登录')
  expect(host.querySelector('.stage-add, .score-gallery-add-button')).toBeNull()
  await act(async () => finish({ maxImagesPerRecord: 20 }))
  expect(host.textContent).toContain('管理模式')
  expect(host.querySelector('.stage-add')).not.toBeNull()
  expect(host.querySelector('.score-gallery-add-button')).not.toBeNull()
})

it('clears an expired login on entry and links back to scores after login', async () => {
  useAuthStore.getState().setToken('expired')
  checkLogin.mockRejectedValue({ response: { status: 401 } })
  await openScores()
  expect(useAuthStore.getState().token).toBeNull()
  const link = host.querySelector('.score-nav-login')
  expect(link?.textContent).toContain('登录已过期，去登录')
  expect(link?.getAttribute('href')).toBe('/login?redirect=%2Fscores')
  expect(host.querySelector('.stage-add, .score-gallery-add-button')).toBeNull()
  expect(host.textContent).toContain('第一场比赛')
})

it('allows retrying a failed check without clearing the saved login', async () => {
  useAuthStore.getState().setToken('valid')
  checkLogin.mockRejectedValueOnce(new Error('offline')).mockResolvedValue({ maxImagesPerRecord: 20 })
  await openScores()
  expect(useAuthStore.getState().token).toBe('valid')
  expect(host.querySelector('.stage-add')).toBeNull()
  await act(async () => host.querySelector<HTMLButtonElement>('.score-nav-end button')!.click())
  expect(host.querySelector('.stage-add')).not.toBeNull()
})
