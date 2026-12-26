import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { ScoreRecord } from '../../types/scores'
import { playerRecord, type Matchup, type matchTrend } from './overviewData'

type Trend = ReturnType<typeof matchTrend>

function Player({ name, side, records }: { name: string; side: string; records: ScoreRecord[] }) {
  const { matches, wins, rate } = playerRecord(records, name)
  return <div className={`duel-player ${side}`}>
    <span title={name}>{name}</span>
    <strong>{rate}<small>%</small></strong>
    <span>总胜率 <i /> {wins} 胜 / {matches} 场</span>
  </div>
}

// Horizontal handles keep each segment inside its two real scores, even at a peak.
function curve(points: number[], x: (index: number) => number) {
  return points.map((value, i) => {
    if (!i) return `M${x(0)},${value}`
    const a = x(i - 1)
    const b = x(i)
    const handle = (b - a) * 0.35
    return `C${a + handle},${points[i - 1]} ${b - handle},${value} ${b},${value}`
  }).join(' ')
}

function Plot({ trend, active, onSelect, onPreview }: {
  trend: Trend
  active: number
  onSelect: (id: number) => void
  onPreview: (id: number | null) => void
}) {
  const uid = useId()
  const viewport = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const node = viewport.current!
    const observer = new ResizeObserver(([{ contentRect }]) => {
      setSize({ width: Math.floor(contentRect.width), height: Math.floor(contentRect.height) })
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  const last = trend.length - 1
  const compact = size.width < 550
  const left = compact ? 28 : 44
  const right = compact ? 18 : 32
  const minStep = compact && last <= 10 ? 20 : 26
  const width = Math.max(size.width, left + right + last * minStep)
  const step = (width - left - right) / Math.max(1, last)
  const x = (i: number) => last ? left + i * step : width / 2
  const bottom = size.height - (compact ? 31 : 40)
  const tick = Math.max(1, Math.ceil(Math.max(...trend.flatMap(p => [p.first, p.second])) / 3))
  const y = (score: number) => bottom - (bottom - 16) * score / (3 * tick)
  const labelStep = Math.ceil((compact ? 40 : 60) / Math.max(1, step))

  const series = (['first', 'second'] as const).map(side => ({
    side,
    path: curve(trend.map(p => y(p[side])), x),
  }))

  useLayoutEffect(() => {
    const node = viewport.current!
    node.scrollLeft = node.scrollWidth
  }, [width, size.width, last])

  return <div className="duel-viewport" ref={viewport} onPointerLeave={() => onPreview(null)}>
    {size.height > 0 && <div className="duel-plot" style={{ width }}>
      <svg width={width} height={size.height} aria-hidden="true">
        {[0, tick, tick * 2, tick * 3].map(value => <g key={value}>
          <text x={left - 12} y={y(value) + 4} textAnchor="end">{value}</text>
          <line x1={left} x2={width - right} y1={y(value)} y2={y(value)} stroke="#ffffff17" />
        </g>)}
        <defs>
          <linearGradient id={uid + 'guide'} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={bottom}>
            <stop stopColor="#f2dfbd" stopOpacity="0" />
            <stop offset=".55" stopColor="#f2dfbd" stopOpacity=".4" />
            <stop offset="1" stopColor="#f2dfbd" stopOpacity=".14" />
          </linearGradient>
          {series.map(({ side, path }) => (
            <g key={side}>
              <clipPath id={uid + side + 'Above'}>
                <path d={`${path} V0 H${left} Z`} />
              </clipPath>
              <linearGradient id={uid + side + 'Wash'} className={side} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".18" />
                <stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient>
            </g>
          ))}
        </defs>
        {/* Tint just the lead between the two curves, in the leading player's colour. */}
        {last > 0 && series.map(({ side, path }) => {
          const other = side === 'first' ? 'second' : 'first'
          return <g key={side} className={side}>
            <path fill={`url(#${uid}${side}Wash)`} clipPath={`url(#${uid}${other}Above)`}
              d={`${path} V${bottom} H${left} Z`} />
            <path d={path} stroke="currentColor" strokeWidth="1.6" fill="none" />
          </g>
        })}
        <line x1={x(active)} x2={x(active)} y1="1" y2={bottom + 6} stroke={`url(#${uid}guide)`} />
        {trend.map((point, i) => {
          const current = i === active
          const tie = point.first === point.second
          const showDate = current || ((last - i) % labelStep === 0 && Math.abs(active - i) >= labelStep)
          return <g key={point.id} transform={`translate(${x(i)} 0)`}>
            {current && <g opacity=".14">
              <circle cy={y(point.first)} r="10" className="first" fill="currentColor" />
              {!tie && <circle cy={y(point.second)} r="10" className="second" fill="currentColor" />}
            </g>}
            <circle cy={y(point.first)} r={tie ? 4.8 : current ? 4 : 2.6} className="first" fill={tie ? '#080808' : 'currentColor'} stroke={tie ? 'currentColor' : '#000'} strokeWidth="1.3" />
            <circle cy={y(point.second)} r={tie ? 2.2 : current ? 4 : 2.6} className="second" fill="currentColor" stroke={tie ? 'none' : '#000'} />
            {showDate && <text y={size.height - 7} textAnchor="middle" className={current ? 'current-date' : ''}>
              {point.date.slice(5).replace('-', '.')}
            </text>}
          </g>
        })}
      </svg>
      {trend.map((point, i) => <button key={point.id} type="button" className="trend-point"
        style={{ left: x(i), width: last ? step : 56 }} tabIndex={active === i ? 0 : -1}
        aria-current={active === i ? "true" : undefined}
        aria-label={`${point.date}，${point.first} 比 ${point.second}`}
        onPointerMove={event => { if (event.pointerType === 'mouse') onPreview(point.id) }}
        onClick={() => onSelect(point.id)}
        onKeyDown={event => {
          if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
          event.preventDefault()
          const next = i + (event.key === 'ArrowLeft' ? -1 : 1)
          if (!trend[next]) return
          onSelect(trend[next].id)
          const target = next > i ? event.currentTarget.nextElementSibling : event.currentTarget.previousElementSibling
          if (target instanceof HTMLElement) target.focus()
        }} />)}
    </div>}
  </div>
}

export default function DuelTrend({ matchup, trend, records }: {
  matchup: Matchup
  trend: Trend
  records: ScoreRecord[]
}) {
  const [pinned, setPinned] = useState<number | null>(null)
  const [preview, setPreview] = useState<number | null>(null)
  const index = trend.findIndex(p => p.id === (preview ?? pinned))
  const active = index < 0 ? trend.length - 1 : index
  const point = trend[active]
  return <div className="score-overview-grid stage-scroll duel-trend">
    <div className="duel-summary">
      <Player name={matchup.first} side="first" records={records} />
      <div className="duel-result">
        <time dateTime={point.date}>{point.date.replace(/-/g, ' . ')}</time>
        <div><strong className="first">{point.first}</strong><i /><strong className="second">{point.second}</strong></div>
        <span>第 {active + 1} 场 <i /> 共 {trend.length} 场</span>
      </div>
      <Player name={matchup.second} side="second" records={records} />
    </div>
    <Plot trend={trend} active={active} onPreview={setPreview} onSelect={id => { setPreview(null); setPinned(id) }} />
    {trend.length === 1 && <p className="duel-note">目前只有一场交手，记录第二场后即可看到趋势。</p>}
  </div>
}
