// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ScoreStage from './ScoreStage'

let host: HTMLDivElement
let root: Root
const onScene = vi.fn()

function renderStage(scene: number, blocked = false) {
  act(() => root.render(<ScoreStage scene={scene} onScene={onScene} blocked={blocked} header={null}
    records={<div className="stage-scroll" />} gallery={<div className="score-gallery-grid" />} overview={null} />))
  Object.defineProperty(host.querySelector('.score-stage'), 'clientHeight', { value: 800 })
}

function wheel(deltaY: number, selector = '.score-stage') {
  const event = new WheelEvent('wheel', { deltaY, bubbles: true, cancelable: true })
  host.querySelector(selector)!.dispatchEvent(event)
  return event.defaultPrevented
}

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  onScene.mockClear()
  host = document.createElement('div')
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  vi.unstubAllGlobals()
})

it('switches at 15% of viewport height and resets when the wheel reverses', () => {
  renderStage(0)
  wheel(119)
  wheel(-10)
  wheel(119)
  expect(onScene).not.toHaveBeenCalled()
  wheel(1)
  expect(onScene).toHaveBeenCalledWith(1)
})

it('closes with the dedication, stops there and allows a return to the trends', () => {
  renderStage(3)
  const letter = host.querySelector<HTMLElement>('.stage-epilogue')!
  expect(letter.inert).toBe(true)
  wheel(119)
  expect(onScene).not.toHaveBeenCalled()
  wheel(1)
  expect(onScene).toHaveBeenCalledWith(4)

  renderStage(4)
  expect(letter.inert).toBe(false)
  expect(letter.getAttribute('data-current')).toBe('true')
  expect(host.querySelector('[aria-live]')?.textContent).toBe('一年又一年')
  wheel(200)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' }))
  expect(onScene).toHaveBeenCalledTimes(1)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp' }))
  expect(onScene).toHaveBeenLastCalledWith(3)
})

it('leaves scrolling to the grid until it reaches an edge, then counts new movement', () => {
  renderStage(1)
  const grid = host.querySelector('.stage-scroll')!
  Object.defineProperties(grid, { scrollHeight: { value: 600 }, clientHeight: { value: 400 } })
  expect(wheel(200, '.stage-scroll')).toBe(false)
  grid.scrollTop = 200
  expect(wheel(119, '.stage-scroll')).toBe(true)
  expect(onScene).not.toHaveBeenCalled()
  wheel(1, '.stage-scroll')
  expect(onScene).toHaveBeenCalledWith(2)
})

it('turns a short wheel notch or arrow key into one full album page', () => {
  renderStage(2)
  const album = host.querySelector('.score-gallery-grid')!
  const scrollBy = vi.fn()
  Object.defineProperties(album, {
    scrollHeight: { value: 1200 }, clientHeight: { value: 400 }, scrollBy: { value: scrollBy },
  })
  expect(wheel(100, '.score-gallery-grid')).toBe(true)
  expect(scrollBy).toHaveBeenCalledWith({ top: 400, behavior: 'auto' })
  album.scrollTop = 400
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }))
  expect(scrollBy).toHaveBeenLastCalledWith({ top: -400 })
  expect(onScene).not.toHaveBeenCalled()
})

it('allows switching from the margins and suspends stage controls during a dialog', () => {
  renderStage(2)
  wheel(-120)
  expect(onScene).toHaveBeenCalledWith(1)
  renderStage(2, true)
  expect(wheel(120)).toBe(false)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown' }))
  expect(onScene).toHaveBeenCalledTimes(1)
})

it('keeps navigation collapsed and pauses scene changes until it closes', () => {
  renderStage(1)
  const button = host.querySelector<HTMLButtonElement>('.stage-menu button')!
  expect(button.getAttribute('aria-expanded')).toBe('false')
  act(() => button.click())
  expect(button.getAttribute('aria-expanded')).toBe('true')
  wheel(120)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
  expect(onScene).not.toHaveBeenCalled()
  act(() => { button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
  expect(button.getAttribute('aria-expanded')).toBe('false')
  wheel(120)
  expect(onScene).toHaveBeenCalledWith(2)
})

