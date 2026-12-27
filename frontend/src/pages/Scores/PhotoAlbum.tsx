import type { ScoreGalleryEntry, ScoreImage, ScoreRecord } from '../../types/scores'
import { scoreImages } from './scoreImages'

export type GalleryDisplayItem = {
  record: ScoreRecord | null
  entry: ScoreGalleryEntry | null
  image: ScoreImage
  title: string
  playedAt: string
  note: string | null
}

export const recordGalleryItem = (record: ScoreRecord, image: ScoreImage): GalleryDisplayItem => ({
  record, entry: null, image, title: record.title, playedAt: record.playedAt, note: record.note,
})

export function albumPages(records: ScoreRecord[], entries: ScoreGalleryEntry[], recordId: number | null) {
  const albums = [
    ...records.filter(r => recordId === null || r.id === recordId)
      .map(record => scoreImages(record).map(image => recordGalleryItem(record, image))),
    ...(recordId === null ? entries : []).map(entry => entry.images.map((image): GalleryDisplayItem => ({
      record: null, entry, image, title: entry.title, playedAt: entry.playedAt, note: entry.note,
    }))),
  ]
  return albums.filter(album => album.length)
    .sort((a, b) => b[0].playedAt.localeCompare(a[0].playedAt))
    .flatMap(album => {
      // Keep a single match together. Split four remaining photos into two pairs.
      const pages: GalleryDisplayItem[][] = []
      for (let i = 0; i < album.length;) {
        const count = album.length - i === 4 ? 2 : 3
        pages.push(album.slice(i, i + count))
        i += count
      }
      return pages
    })
}

const folio = (n: number) => String(n).padStart(2, '0')

export default function PhotoAlbum({ pages, onOpen }: {
  pages: GalleryDisplayItem[][]
  onOpen: (item: GalleryDisplayItem) => void
}) {
  return <div className="score-gallery-grid" aria-label="比赛图库" tabIndex={0}>
    {pages.map((photos, index) => {
      const { record, playedAt, title, image } = photos[0]
      const date = playedAt.slice(0, 10)
      return <div className="album-page" key={image.imageKey}>
        <figure className="album-print" aria-label={title}>
          <div className="album-frames">
            {photos.map((item, i) => <button type="button" className="score-gallery-tile" key={item.image.imageKey}
              aria-label={`查看 ${title} 的照片 ${i + 1}`} onClick={() => onOpen(item)}>
              <img src={item.image.imageUrl} alt={`${title} 的现场照片`} loading="lazy"
                onLoad={({ currentTarget: img }) => img.classList.toggle('portrait', img.naturalHeight > img.naturalWidth)} />
            </button>)}
          </div>
          <figcaption>
            <time dateTime={date}>{date.replace(/-/g, ' . ')}</time>
            {record ? <span className="album-match">
              <span>{record.playerOne}</span>
              <strong>{record.scoreOne}<i />{record.scoreTwo}</strong>
              <span>{record.playerTwo}</span>
            </span> : <span className="album-title" title={title}>{title}</span>}
            {pages.length > 1 && <span className="album-folio" aria-label={`第 ${index + 1} 页，共 ${pages.length} 页`}>
              {folio(index + 1)}<i />{folio(pages.length)}
            </span>}
          </figcaption>
        </figure>
      </div>
    })}
  </div>
}
