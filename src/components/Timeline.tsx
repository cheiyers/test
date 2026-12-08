import { useState } from 'react'

export type TransitionKind = 'cut' | 'dissolve'
export type TrackId = 'picture' | 'voice' | 'caption'

export type Take = { id: string; label: string }

export type ClipEdit = {
  inPoint: number
  outPoint: number
  crop: boolean
  transition: TransitionKind
  dissolve: number
  exposure: number
  contrast: number
  saturation: number
  temperature: number
  overlay: boolean
  takes: Take[]
  activeTakeId: string
}

export type TimelineState = {
  picture: string[]
  voice: string[]
  caption: string[]
  clips: Record<string, ClipEdit>
}

export type TimelineShot = {
  id: string
  name: string
  script: string
  videoNote: string
  voiceNote: string
  videoStale?: boolean
  voiceStale?: boolean
}

const tracks: Array<{ id: TrackId; label: string }> = [
  { id: 'picture', label: '画面' },
  { id: 'voice', label: '配音' },
  { id: 'caption', label: '字幕' },
]

export function createClip(): ClipEdit {
  const take: Take = { id: `take-${Math.random().toString(36).slice(2, 8)}`, label: '尚未生成' }
  return {
    inPoint: 0,
    outPoint: 4,
    crop: true,
    transition: 'cut',
    dissolve: 0.5,
    exposure: 0,
    contrast: 0,
    saturation: 0,
    temperature: 0,
    overlay: false,
    takes: [take],
    activeTakeId: take.id,
  }
}

export function emptyTimeline(shotId: string): TimelineState {
  return {
    picture: [shotId],
    voice: [shotId],
    caption: [shotId],
    clips: { [shotId]: createClip() },
  }
}

export function withShot(timeline: TimelineState, shotId: string): TimelineState {
  if (timeline.clips[shotId]) return timeline
  return {
    picture: [...timeline.picture, shotId],
    voice: [...timeline.voice, shotId],
    caption: [...timeline.caption, shotId],
    clips: { ...timeline.clips, [shotId]: createClip() },
  }
}

export function recordGeneration(clip: ClipEdit): ClipEdit {
  const pending = clip.takes.length === 1 && clip.takes[0].label === '尚未生成'
  if (pending) {
    const take = { ...clip.takes[0], label: '素材 1' }
    return { ...clip, takes: [take], activeTakeId: take.id }
  }
  const take: Take = { id: `take-${Date.now()}`, label: `素材 ${clip.takes.length + 1}` }
  return { ...clip, takes: [...clip.takes, take], activeTakeId: take.id }
}

export function gradeFilter(clip: ClipEdit) {
  const brightness = 1 + clip.exposure / 100
  const contrast = 1 + clip.contrast / 100
  const saturate = 1 + clip.saturation / 100
  return `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) hue-rotate(${clip.temperature * 0.8}deg)`
}

export function missingPieces(shots: TimelineShot[], order: string[]) {
  const lines: string[] = []
  for (const id of order) {
    const shot = shots.find((item) => item.id === id)
    if (!shot) continue
    const gaps: string[] = []
    if (!shot.videoNote || shot.videoStale) gaps.push(shot.videoStale ? '视频已过期' : '视频')
    if (!shot.voiceNote || shot.voiceStale) gaps.push(shot.voiceStale ? '配音已过期' : '配音')
    if (!shot.script.trim()) gaps.push('字幕')
    if (gaps.length > 0) lines.push(`${shot.name}缺${gaps.join('、')}`)
  }
  return lines
}

function stamp(seconds: number) {
  const ms = Math.max(0, Math.round(seconds * 1000))
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.floor((ms % 3600000) / 60000)
  const secs = Math.floor((ms % 60000) / 1000)
  const millis = ms % 1000
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${pad(hours)}:${pad(minutes)}:${pad(secs)},${String(millis).padStart(3, '0')}`
}

export function describeExport(shots: TimelineShot[], timeline: TimelineState) {
  const nameOf = (id: string) => shots.find((item) => item.id === id)?.name ?? '镜头'
  const lineFor = (label: string, order: string[]) => `${label}：${order.map(nameOf).join(' → ')}`
  const details = timeline.picture.map((id) => {
    const clip = timeline.clips[id]
    const shot = shots.find((item) => item.id === id)
    const take = clip.takes.find((item) => item.id === clip.activeTakeId)?.label ?? '素材'
    const transition = clip.transition === 'dissolve' ? `叠化 ${clip.dissolve.toFixed(1)} 秒` : '硬切'
    const grade = `曝光 ${clip.exposure}，对比 ${clip.contrast}，饱和 ${clip.saturation}，色温 ${clip.temperature}`
    const crop = clip.crop ? '按画幅裁切' : '不裁画面'
    const overlay = clip.overlay ? '，叠在画面二' : ''
    return `${nameOf(id)}：${clip.inPoint.toFixed(1)}–${clip.outPoint.toFixed(1)} 秒，${transition}，${grade}，${crop}，${take}${overlay}。旁白：${shot?.script.trim() || '无'}`
  })
  const summary = [lineFor('画面顺序', timeline.picture), lineFor('配音顺序', timeline.voice), lineFor('字幕顺序', timeline.caption), ...details].join('\n')

  let cursor = 0
  const cues = timeline.picture.map((id, index) => {
    const clip = timeline.clips[id]
    const length = Math.max(0.1, clip.outPoint - clip.inPoint)
    const start = cursor
    const end = start + length
    const overlap = clip.transition === 'dissolve' ? clip.dissolve : 0
    cursor = Math.max(start, end - overlap)
    const shot = shots.find((item) => item.id === id)
    return `${index + 1}\n${stamp(start)} --> ${stamp(end)}\n${shot?.script.trim() || nameOf(id)}`
  })
  return { summary, srt: cues.join('\n\n') }
}

function moveOrder(order: string[], shotId: string, direction: -1 | 1) {
  const index = order.indexOf(shotId)
  const next = index + direction
  if (index < 0 || next < 0 || next >= order.length) return order
  const copy = [...order]
  const [item] = copy.splice(index, 1)
  copy.splice(next, 0, item)
  return copy
}

export function Timeline({
  shots,
  timeline,
  onChange,
}: {
  shots: TimelineShot[]
  timeline: TimelineState
  onChange: (timeline: TimelineState) => void
}) {
  const [selectedId, setSelectedId] = useState(timeline.picture[0] ?? '')
  const selected = timeline.clips[selectedId]
  const selectedShot = shots.find((item) => item.id === selectedId)

  const reorder = (track: TrackId, shotId: string, direction: -1 | 1) => {
    onChange({ ...timeline, [track]: moveOrder(timeline[track], shotId, direction) })
  }

  const dropOn = (track: TrackId, targetId: string, payload: string) => {
    const source = payload.split(':')
    if (source[0] !== track || !source[1] || source[1] === targetId) return
    const without = timeline[track].filter((id) => id !== source[1])
    const index = without.indexOf(targetId)
    without.splice(index < 0 ? without.length : index, 0, source[1])
    onChange({ ...timeline, [track]: without })
    setSelectedId(source[1])
  }

  const patchClip = (patch: Partial<ClipEdit>) => {
    if (!selected) return
    onChange({
      ...timeline,
      clips: { ...timeline.clips, [selectedId]: { ...selected, ...patch } },
    })
  }

  const overlayClips = timeline.picture.filter((id) => timeline.clips[id]?.overlay)

  return (
    <div className="mt-5 rounded-xl border border-[#A9B4C6]/20 bg-[#0B0F16] p-4">
      <p className="text-sm">时间线</p>
      <p className="mt-1 text-xs leading-relaxed text-[#A9B4C6]">
        拖动某一轨只改变这一轨的顺序。裁切、转场、调色和替换留在选中的镜头上。
      </p>
      <div className="mt-4 space-y-3">
        {tracks.map((track) => (
          <TrackRow
            key={track.id}
            label={track.label}
            track={track.id}
            order={timeline[track.id]}
            shots={shots}
            clips={timeline.clips}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onMove={reorder}
            onDrop={dropOn}
          />
        ))}
        <TrackRow
          label="画面二"
          track="picture"
          order={overlayClips}
          shots={shots}
          clips={timeline.clips}
          selectedId={selectedId}
          onSelect={setSelectedId}
          onMove={reorder}
          onDrop={dropOn}
          locked
        />
      </div>
      {selected && selectedShot ? (
        <div className="mt-4 grid gap-3 border-t border-[#A9B4C6]/15 pt-4 sm:grid-cols-2">
          <p className="sm:col-span-2 text-sm">
            {selectedShot.name}
            <span className="ml-2 text-xs text-[#A9B4C6]">替换后保留入出点、转场和调色</span>
          </p>
          <label className="text-xs text-[#A9B4C6]">
            替换素材
            <select
              value={selected.activeTakeId}
              onChange={(event) => patchClip({ activeTakeId: event.target.value })}
              className="mt-1 w-full rounded-lg border border-[#A9B4C6]/20 bg-[#151A24] px-3 py-2 text-sm text-[#F4EFE6]"
            >
              {selected.takes.map((take) => (
                <option key={take.id} value={take.id}>
                  {take.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              checked={selected.overlay}
              onChange={(event) => patchClip({ overlay: event.target.checked })}
            />
            叠到画面二
          </label>
          <NumberField
            label="入点（秒）"
            value={selected.inPoint}
            min={0}
            max={selected.outPoint - 0.1}
            onChange={(inPoint) => patchClip({ inPoint })}
          />
          <NumberField
            label="出点（秒）"
            value={selected.outPoint}
            min={selected.inPoint + 0.1}
            max={60}
            onChange={(outPoint) => patchClip({ outPoint })}
          />
          <label className="flex items-center gap-2 text-sm sm:col-span-2">
            <input
              type="checkbox"
              checked={selected.crop}
              onChange={(event) => patchClip({ crop: event.target.checked })}
            />
            按项目画幅裁画面
          </label>
          <label className="text-xs text-[#A9B4C6]">
            转场
            <select
              value={selected.transition}
              onChange={(event) => patchClip({ transition: event.target.value as TransitionKind })}
              className="mt-1 w-full rounded-lg border border-[#A9B4C6]/20 bg-[#151A24] px-3 py-2 text-sm text-[#F4EFE6]"
            >
              <option value="cut">硬切</option>
              <option value="dissolve">叠化</option>
            </select>
          </label>
          <NumberField
            label="叠化时长（秒）"
            value={selected.dissolve}
            min={0.1}
            max={2}
            step={0.1}
            disabled={selected.transition !== 'dissolve'}
            onChange={(dissolve) => patchClip({ dissolve })}
          />
          <Slider label="曝光" value={selected.exposure} onChange={(exposure) => patchClip({ exposure })} />
          <Slider label="对比" value={selected.contrast} onChange={(contrast) => patchClip({ contrast })} />
          <Slider label="饱和" value={selected.saturation} onChange={(saturation) => patchClip({ saturation })} />
          <Slider label="色温" value={selected.temperature} onChange={(temperature) => patchClip({ temperature })} />
        </div>
      ) : null}
    </div>
  )
}

function TrackRow({
  label,
  track,
  order,
  shots,
  clips,
  selectedId,
  onSelect,
  onMove,
  onDrop,
  locked,
}: {
  label: string
  track: TrackId
  order: string[]
  shots: TimelineShot[]
  clips: Record<string, ClipEdit>
  selectedId: string
  onSelect: (id: string) => void
  onMove: (track: TrackId, shotId: string, direction: -1 | 1) => void
  onDrop: (track: TrackId, targetId: string, payload: string) => void
  locked?: boolean
}) {
  return (
    <div className="grid grid-cols-[52px_minmax(0,1fr)] items-center gap-2">
      <span className="text-xs text-[#A9B4C6]">{label}</span>
      <div className="flex gap-2 overflow-x-auto">
        {order.length === 0 ? <span className="text-xs text-[#A9B4C6]">这一轨还是空的</span> : null}
        {order.map((id) => {
          const shot = shots.find((item) => item.id === id)
          const clip = clips[id]
          if (!shot || !clip) return null
          return (
            <div
              key={`${label}-${id}`}
              draggable={!locked}
              onDragStart={(event) => {
                if (locked) return
                event.dataTransfer.setData('text/plain', `${track}:${id}`)
              }}
              onDragOver={(event) => {
                if (!locked) event.preventDefault()
              }}
              onDrop={(event) => {
                if (locked) return
                event.preventDefault()
                onDrop(track, id, event.dataTransfer.getData('text/plain'))
              }}
              onClick={() => onSelect(id)}
              className={`min-w-[140px] rounded-lg border bg-[#151A24] p-2 text-left ${
                selectedId === id ? 'border-[#E4C48A]' : 'border-[#A9B4C6]/25'
              }`}
            >
              {track === 'picture' || label === '画面二' ? (
                <span
                  className="mb-2 block h-2 rounded-full bg-[#E4C48A]"
                  style={{ filter: gradeFilter(clip) }}
                />
              ) : null}
              <span className="block text-sm">{shot.name}</span>
              <span className="mt-1 block text-[11px] text-[#A9B4C6]">
                {clip.inPoint.toFixed(1)}–{clip.outPoint.toFixed(1)} 秒
                {clip.transition === 'dissolve' ? ' · 叠化' : ' · 硬切'}
              </span>
              {locked ? null : (
                <span className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      onMove(track, id, -1)
                    }}
                    className="text-xs text-[#E4C48A]"
                  >
                    前移
                  </button>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation()
                      onMove(track, id, 1)
                    }}
                    className="text-xs text-[#E4C48A]"
                  >
                    后移
                  </button>
                </span>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function NumberField({
  label,
  value,
  min,
  max,
  step = 0.1,
  disabled,
  onChange,
}: {
  label: string
  value: number
  min: number
  max: number
  step?: number
  disabled?: boolean
  onChange: (value: number) => void
}) {
  return (
    <label className="text-xs text-[#A9B4C6]">
      {label}
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onChange={(event) => {
          const next = Number(event.target.value)
          if (Number.isNaN(next)) return
          onChange(Math.min(max, Math.max(min, next)))
        }}
        className="mt-1 w-full rounded-lg border border-[#A9B4C6]/20 bg-[#151A24] px-3 py-2 text-sm text-[#F4EFE6] outline-none disabled:opacity-40"
      />
    </label>
  )
}

function Slider({
  label,
  value,
  onChange,
}: {
  label: string
  value: number
  onChange: (value: number) => void
}) {
  return (
    <label className="text-xs text-[#A9B4C6]">
      {label} {value}
      <input
        type="range"
        min={-50}
        max={50}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-2 w-full accent-[#E4C48A]"
      />
    </label>
  )
}
