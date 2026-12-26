import { CameraOutlined, HolderOutlined } from '@ant-design/icons'
import { useRef } from 'react'
import type { ScoreRecord } from '../../types/scores'
import { scoreImages } from './scoreImages'

type MatchGridProps = {
  records: ScoreRecord[]
  onOpen: (id: number) => void
  onReorder: (source: number, target: number) => void
}

export default function MatchGrid({ records, onOpen, onReorder }: MatchGridProps) {
  const dragged = useRef<number | null>(null)
  return <div className="stage-scroll match-grid" tabIndex={0} aria-label="比赛记录，拖动日期或使用 Alt 和左右方向键调整顺序">
    {records.map((record, index) => {
      const photos = scoreImages(record).length
      return <article key={record.id} className="match-ticket"
        onDragOver={event => event.preventDefault()}
        onDrop={event => {
          event.preventDefault()
          if (dragged.current !== null) onReorder(dragged.current, record.id)
          dragged.current = null
        }}>
        <button type="button" className="match-grip" draggable
          onDragStart={event => {
            dragged.current = record.id
            event.dataTransfer.effectAllowed = 'move'
            event.dataTransfer.setData('text/plain', record.title)
          }}
          onDragEnd={() => { dragged.current = null }}
          onKeyDown={event => {
            if (!event.altKey || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return
            event.preventDefault()
            const next = records[index + (event.key === 'ArrowLeft' ? -1 : 1)]
            if (next) onReorder(record.id, next.id)
          }}
          aria-label={`${record.title}，点击查看详情，拖动排序，Alt + 左右方向键调整顺序`}
          onClick={() => onOpen(record.id)}>
          <time dateTime={record.playedAt}>{record.playedAt.slice(0, 10).replace(/-/g, ' . ')}</time>
          <span className="match-title">{record.title}</span>
          <HolderOutlined />
        </button>
        <button type="button" className="match-summary" onClick={() => onOpen(record.id)}
          aria-label={`查看 ${record.title}，${record.playerOne} ${record.scoreOne} 比 ${record.scoreTwo} ${record.playerTwo}`}>
          <span className="match-score">
            <span className={record.scoreOne > record.scoreTwo ? 'winner' : ''}><strong>{record.scoreOne}</strong><span>{record.playerOne}</span></span>
            <i aria-hidden="true" />
            <span className={record.scoreTwo > record.scoreOne ? 'winner' : ''}><strong>{record.scoreTwo}</strong><span>{record.playerTwo}</span></span>
          </span>
          <span className="match-meta">
            {record.venue && <span className="match-venue">{record.venue}</span>}
            <time dateTime={record.playedAt}>{record.playedAt.slice(11, 16)}</time>
            {photos > 0 && <span className="match-photos"><CameraOutlined /> {photos}</span>}
          </span>
        </button>
      </article>
    })}
  </div>
}

