import { useEffect, useRef, useState, type ReactNode } from 'react'
import './stage.css'

const chapters = ['开场', '比赛记录', '比赛图库', '对阵走势', '一年又一年']
const epilogue = chapters.length - 1
const threshold = 0.15

function canScroll(area: Element | null, delta: number) {
  if (!area) return false
  return delta > 0 ? area.scrollTop + area.clientHeight < area.scrollHeight - 1 : area.scrollTop > 1
}

type StageProps = {
  scene: number
  onScene: (index: number) => void
  header: ReactNode
  records: ReactNode
  gallery: ReactNode
  overview: ReactNode
  blocked: boolean
}

export default function ScoreStage({ scene, onScene, header, records, gallery, overview, blocked }: StageProps) {
  const root = useRef<HTMLDivElement>(null)
  const previousScene = useRef(scene)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const stage = root.current
    if (!stage || blocked || menuOpen) return
    let distance = 0
    let lastWheel = 0
    let albumLockedUntil = 0
    let albumDistance = 0
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const lockedUntil = previousScene.current === scene || reduced ? 0 : performance.now() + 780
    previousScene.current = scene
    let touch: { x: number; y: number; atTop: boolean; atBottom: boolean; album: Element | null } | null = null
    const turnPage = (album: Element, delta: number) => {
      album.scrollBy({ top: Math.sign(delta) * album.clientHeight, behavior: reduced ? 'auto' : 'smooth' })
    }
    const move = (delta: number) => {
      const next = scene + Math.sign(delta)
      if (next >= 0 && next < chapters.length) onScene(next)
    }
    const areaFor = (target: EventTarget | null) =>
      target instanceof Element ? target.closest('.stage-scroll, .score-gallery-grid') : null

    const wheel = (event: WheelEvent) => {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return
      const height = stage.clientHeight
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? height : 1)
      const now = performance.now()
      // Keep the tail of a trackpad gesture from advancing a second chapter.
      if (now < lockedUntil) {
        event.preventDefault()
        return
      }
      const area = areaFor(event.target)
      const inAlbum = area?.classList.contains('score-gallery-grid')
      if (inAlbum && now < albumLockedUntil) {
        event.preventDefault()
        return
      }
      if (area && canScroll(area, delta)) {
        distance = 0
        if (inAlbum) {
          // Native snap can swallow a wheel notch shorter than half a page.
          event.preventDefault()
          if (now - lastWheel > 250 || albumDistance * delta < 0) albumDistance = 0
          lastWheel = now
          albumDistance += delta
          if (Math.abs(albumDistance) >= 32) {
            turnPage(area, delta)
            albumDistance = 0
            albumLockedUntil = now + (reduced ? 100 : 450)
          }
        }
        return
      }
      albumDistance = 0
      event.preventDefault()
      if (now - lastWheel > 800 || distance * delta < 0) distance = 0
      lastWheel = now
      distance += delta
      if (Math.abs(distance) >= height * threshold) {
        move(distance)
        distance = 0
      }
    }
    const start = (event: TouchEvent) => {
      const finger = event.touches[0]
      const area = areaFor(event.target)
      touch = event.touches.length === 1 ? {
        x: finger.clientX, y: finger.clientY, atTop: !canScroll(area, -1), atBottom: !canScroll(area, 1),
        album: area?.classList.contains('score-gallery-grid') ? area : null,
      } : null
    }
    const end = (event: TouchEvent) => {
      if (!touch) return
      const finger = event.changedTouches[0]
      const delta = touch.y - finger.clientY
      if (Math.abs(delta) > Math.abs(touch.x - finger.clientX)) {
        const atEdge = delta > 0 ? touch.atBottom : touch.atTop
        if (atEdge && Math.abs(delta) >= stage.clientHeight * threshold) move(delta)
        else if (!atEdge && touch.album && Math.abs(delta) >= 40) turnPage(touch.album, delta)
      }
      touch = null
    }
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        (event.target instanceof Element && event.target.closest('select, input, textarea, [role=dialog]'))) return
      if (!['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp'].includes(event.key)) return
      const delta = event.key.endsWith('Down') ? 1 : -1
      const area = stage.querySelector('[data-current="true"] :is(.stage-scroll, .score-gallery-grid)')
      event.preventDefault()
      if (area && canScroll(area, delta)) {
        const fullPage = event.key.startsWith('Page') || area.classList.contains('score-gallery-grid')
        area.scrollBy({ top: delta * (fullPage ? area.clientHeight : 70) })
      } else if (!event.repeat) move(delta)
    }
    stage.addEventListener('wheel', wheel, { passive: false })
    stage.addEventListener('touchstart', start, { passive: true })
    stage.addEventListener('touchend', end)
    window.addEventListener('keydown', keys)
    return () => {
      stage.removeEventListener('wheel', wheel)
      stage.removeEventListener('touchstart', start)
      stage.removeEventListener('touchend', end)
      window.removeEventListener('keydown', keys)
    }
  }, [scene, onScene, blocked, menuOpen])

  return <div className="score-stage" data-scene={scene} ref={root}>
    <section className="stage-cover" aria-label="侧光下的黑八" ref={node => { if (node) node.inert = scene !== 0 }}>
      <div className="stage-ball" />
      <svg className="stage-dust" viewBox="-400 -300 800 600" aria-hidden="true">
        <path d="M-190 -34h.1 M-102 -151h.1 M-245 27h.1 M-61 -209h.1 M112 -196h.1 M157 -94h.1 M256 -17h.1 M218 58h.1 M25 -182h.1" />
        <path opacity=".6" d="M-344 37h.1 M-126 -203h.1 M-180 -126h.1 M-165 52h.1 M-304 -64h.1 M-13 -226h.1 M93 -140h.1 M153 26h.1 M187 -46h.1 M271 -114h.1 M310 42h.1 M236 -71h.1" />
        <path opacity=".35" strokeWidth="2.5" d="M-153 -80h.1 M-327 -146h.1 M-228 -88h.1 M-53 -174h.1 M73 -229h.1 M196 -154h.1 M166 78h.1 M361 -30h.1" />
      </svg>
    </section>
    <div className="stage-room" ref={node => { if (node) node.inert = scene === 0 }}>
      <div className="stage-cue" aria-hidden="true" />
      <div className="stage-rack" aria-hidden="true" />
      {menuOpen && <div className="stage-dismiss" aria-hidden="true" onPointerDown={() => setMenuOpen(false)} />}
      <div className="stage-menu"
        onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false)
        }}
        onKeyDown={event => {
          if (event.key !== 'Escape' || !menuOpen) return
          setMenuOpen(false)
          menuButton.current?.focus()
        }}>
        <button type="button" ref={menuButton} aria-expanded={menuOpen} aria-controls="stage-links"
          aria-label={menuOpen ? '关闭导航' : '打开导航'} onClick={() => setMenuOpen(open => !open)}>
          <span /><span />
        </button>
        <div id="stage-links" hidden={!menuOpen}>{header}</div>
      </div>
      <div className="stage-content">
        {[records, gallery, overview].map((panel, index) =>
          <div key={index} className="stage-panel" data-current={scene === index + 1}
            ref={node => { if (node) node.inert = scene !== index + 1 }}>
            {panel}
          </div>)}
      </div>
      <section className="stage-panel stage-epilogue" data-current={scene === epilogue}
        ref={node => { if (node) node.inert = scene !== epilogue }} aria-labelledby="epilogue-title">
        <div className="stage-scroll epilogue-layout">
          <div className="epilogue-letter">
            <h2 id="epilogue-title">{chapters[epilogue]}</h2>
            <p>人生难得三两挚友，<br />闲聊雅致，同进退共精进。</p>
            <p>相伴于一段人生旅途，<br />沉醉于一段共同爱好，此乃人生幸事。</p>
            <p>忽而惊觉一年又一年，<br />与徐哥的台球之旅已有三年有余，</p>
            <p className="epilogue-invite">填满了一段美好的金色回忆。</p>
          </div>
          <img className="epilogue-pair" alt="暖光下，黑八与白球并肩而立" src="/scores/together.webp" />
        </div>
      </section>
      <span className="score-visually-hidden" aria-live="polite">{chapters[scene]}</span>
    </div>
  </div>
}

