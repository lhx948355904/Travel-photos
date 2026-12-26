import { useState } from 'react'
import type { ScoreRecord } from '../../types/scores'
import DuelTrend from './DuelTrend'
import { collectMatchups, matchTrend } from './overviewData'

export default function ScoreOverview({ records }: { records: ScoreRecord[] }) {
  const [selectedKey, setSelectedKey] = useState('')
  const matchups = collectMatchups(records)
  const selected = matchups.find((matchup) => matchup.key === selectedKey) || matchups[0]
  if (!selected) return <div className="score-state">暂无可比较的对阵</div>

  const trend = matchTrend(selected)
  return <section className="score-overview" aria-labelledby="score-overview-heading">
    <div className="score-overview-heading">
      <div className="score-visually-hidden"><h2 id="score-overview-heading">对阵走势</h2><p>按比赛日期查看双方胜局数，胜率统计使用全部已记录比赛。</p></div>
      {matchups.length > 1 && <label>选择对阵
        <select value={selected.key} onChange={(event) => setSelectedKey(event.target.value)}>
          {matchups.map((matchup) => <option key={matchup.key} value={matchup.key}>{matchup.first} · {matchup.second}</option>)}
        </select>
      </label>}
    </div>
    <DuelTrend key={selected.key} matchup={selected} trend={trend} records={records} />
    <table className="score-visually-hidden"><caption>{selected.first} 与 {selected.second} 历次对阵胜局</caption><thead><tr><th>日期</th><th>{selected.first}</th><th>{selected.second}</th></tr></thead><tbody>{trend.map((point) => <tr key={point.id}><td>{point.date}</td><td>{point.first}</td><td>{point.second}</td></tr>)}</tbody></table>
  </section>
}
