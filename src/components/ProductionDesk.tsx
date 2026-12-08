import { useEffect, useMemo, useState } from 'react'
import { Clapperboard, Code2, Image, MessageSquare, Plus, Scan } from 'lucide-react'
import {
  describeExport,
  emptyTimeline,
  missingPieces,
  recordGeneration,
  Timeline,
  withShot,
  type TimelineState,
} from './Timeline.tsx'

type ModuleId = 'analyze' | 'plan' | 'assets' | 'prompt' | 'generate'
type DeskView = 'desk' | 'settings' | 'outputs'
type Capability = 'script' | 'image' | 'video' | 'speech'

type Shot = {
  id: string
  name: string
  brief: string
  duration: string
  ratio: '9:16' | '16:9'
  style: string
  script: string
  storyboard: string
  frameNote: string
  prompt: string
  camera: string
  videoNote: string
  voiceNote: string
  recorded: ModuleId[]
}

type OutputItem = {
  id: string
  shotName: string
  kind: string
  text: string
  files?: Array<{ name: string; content: string; mime: string }>
}

type SavedDesk = {
  shots: Shot[]
  shotId: string
  timeline: TimelineState
  outputs: OutputItem[]
}

function initialDesk(): SavedDesk {
  try {
    const raw = localStorage.getItem('drift-desk')
    if (raw) {
      const data = JSON.parse(raw) as SavedDesk
      if (Array.isArray(data.shots) && data.shots.length > 0 && data.timeline?.clips) return data
    }
  } catch {
    // 忽略损坏的本地记录，从第一个镜头重新开始。
  }
  const shot = emptyShot(1)
  return { shots: [shot], shotId: shot.id, timeline: emptyTimeline(shot.id), outputs: [] }
}

const modules: Array<{
  id: ModuleId
  eyebrow: string
  title: string
  subtitle: string
  blurb: string
  suggestion: string
  needs: Capability | null
}> = [
  {
    id: 'analyze',
    eyebrow: 'ANALYZE',
    title: '选题',
    subtitle: '需求、时长、画幅和风格',
    blurb: '先写下这条片子要讲什么。改这里之后，下游会标为过期。',
    suggestion: '一条 30 秒的雨夜街道口播',
    needs: null,
  },
  {
    id: 'plan',
    eyebrow: 'PLAN',
    title: '方案',
    subtitle: '文案和分镜',
    blurb: '先把文案和分镜定下来，确认之后才往下走。',
    suggestion: '按这个选题写口播稿和分镜',
    needs: 'script',
  },
  {
    id: 'assets',
    eyebrow: 'ASSETS',
    title: '资产',
    subtitle: '关键帧和参考画面',
    blurb: '先确认关键帧，再拿它去生成镜头视频。',
    suggestion: '为当前镜头出一张关键帧',
    needs: 'image',
  },
  {
    id: 'prompt',
    eyebrow: 'PROMPT',
    title: '提示词',
    subtitle: '画面描述、运镜和估算',
    blurb: '这一步只整理要提交的描述。提交视频前先看估算。',
    suggestion: '慢推，雨丝落在霓虹上',
    needs: null,
  },
  {
    id: 'generate',
    eyebrow: 'GENERATE',
    title: '生成',
    subtitle: '视频、配音、字幕和时间线',
    blurb: '在时间线上排序、替换、裁切、加转场和调色。缺视频、配音或字幕时不导出半成品。',
    suggestion: '生成当前镜头的视频和配音',
    needs: 'video',
  },
]

const capabilityLabel: Record<Capability, string> = {
  script: '文案',
  image: '出图',
  video: '视频',
  speech: '配音',
}

const moduleIcon = {
  analyze: Scan,
  plan: MessageSquare,
  assets: Image,
  prompt: Code2,
  generate: Clapperboard,
}

function emptyShot(index: number): Shot {
  return {
    id: `shot-${index}-${Date.now()}`,
    name: index === 1 ? '第一个镜头' : `第 ${index} 个镜头`,
    brief: '',
    duration: '30',
    ratio: '9:16',
    style: '',
    script: '',
    storyboard: '',
    frameNote: '',
    prompt: '',
    camera: '',
    videoNote: '',
    voiceNote: '',
    recorded: [],
  }
}

function mask(value: string) {
  if (!value) return '未配置'
  const tail = value.slice(-4)
  return `已配置 · ••••${tail}`
}

export function ProductionDesk() {
  const [desk] = useState(initialDesk)
  const [view, setView] = useState<DeskView>('desk')
  const [moduleId, setModuleId] = useState<ModuleId>('plan')
  const [shots, setShots] = useState<Shot[]>(desk.shots)
  const [shotId, setShotId] = useState(desk.shotId)
  const [timeline, setTimeline] = useState<TimelineState>(desk.timeline)
  const [draft, setDraft] = useState('')
  const [keys, setKeys] = useState<Record<Capability, string>>({
    script: '',
    image: '',
    video: '',
    speech: '',
  })
  const [keyDraft, setKeyDraft] = useState<Record<Capability, string>>({
    script: '',
    image: '',
    video: '',
    speech: '',
  })
  const [outputs, setOutputs] = useState<OutputItem[]>(desk.outputs)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    localStorage.setItem('drift-desk', JSON.stringify({ shots, shotId, timeline, outputs }))
  }, [shots, shotId, timeline, outputs])

  const shot = shots.find((item) => item.id === shotId) ?? shots[0]
  const current = modules.find((item) => item.id === moduleId) ?? modules[1]
  const recordedCount = shot.recorded.length

  const preview = useMemo(() => {
    const lines = [
      shot.brief && `选题：${shot.brief}`,
      shot.script && `文案：${shot.script}`,
      shot.storyboard && `分镜：${shot.storyboard}`,
      shot.frameNote && `关键帧：${shot.frameNote}`,
      shot.prompt && `提示词：${shot.prompt}`,
    ].filter(Boolean)
    return lines.length > 0 ? lines.join('\n') : '还没有已确认的记录。'
  }, [shot])

  const updateShot = (patch: Partial<Shot>, mark?: ModuleId) => {
    setShots((currentShots) =>
      currentShots.map((item) => {
        if (item.id !== shot.id) return item
        const recorded = mark && !item.recorded.includes(mark) ? [...item.recorded, mark] : item.recorded
        return { ...item, ...patch, recorded }
      }),
    )
  }

  const addOutput = (kind: string, text: string) => {
    setOutputs((items) => [{ id: `${Date.now()}`, shotName: shot.name, kind, text }, ...items])
  }

  const runModule = () => {
    const text = draft.trim()
    if (current.needs && !keys[current.needs]) {
      setNotice(`${capabilityLabel[current.needs]}还没有密钥。先到工具设置填写。`)
      return
    }
    setNotice('')
    if (moduleId === 'analyze') {
      updateShot(
        {
          brief: text || shot.brief || '一条安静的雨夜街道短片',
          style: shot.style || '暖色，手持轻晃',
        },
        'analyze',
      )
      addOutput('选题', text || shot.brief || '一条安静的雨夜街道短片')
    }
    if (moduleId === 'plan') {
      const script = text || '雨还在下。你不用一次想完所有镜头，先把这一条走完。'
      updateShot(
        {
          script,
          storyboard: '镜头 1：街道远景，雨丝和霓虹。旁白进入。',
        },
        'plan',
      )
      addOutput('文案', script)
    }
    if (moduleId === 'assets') {
      const frame = text || '雨夜街道的关键帧，暖色灯光，人物站在画面左侧。'
      updateShot({ frameNote: frame }, 'assets')
      addOutput('关键帧', frame)
    }
    if (moduleId === 'prompt') {
      const prompt = text || shot.prompt || '慢推，雨丝落在霓虹上，人物保持静止。'
      updateShot({ prompt, camera: shot.camera || '慢推' }, 'prompt')
      addOutput('提示词', prompt)
    }
    if (moduleId === 'generate') {
      if (!keys.speech) {
        setNotice('配音还没有密钥。视频可以先记一笔，成片仍要等配音。')
      }
      const video = text || '当前镜头视频已排队。连点不会再次提交。'
      updateShot({ videoNote: video, voiceNote: keys.speech ? '配音已按旁白生成。' : shot.voiceNote }, 'generate')
      setTimeline((current) => {
        const clip = current.clips[shot.id]
        if (!clip) return current
        return { ...current, clips: { ...current.clips, [shot.id]: recordGeneration(clip) } }
      })
      addOutput('镜头视频', video)
    }
    setDraft('')
  }

  const saveKey = (capability: Capability) => {
    const value = keyDraft[capability].trim()
    if (!value) return
    setKeys((currentKeys) => ({ ...currentKeys, [capability]: value }))
    setKeyDraft((currentDraft) => ({ ...currentDraft, [capability]: '' }))
  }

  const clearKey = (capability: Capability) => {
    setKeys((currentKeys) => ({ ...currentKeys, [capability]: '' }))
  }

  return (
    <div className="min-h-screen bg-[#1F1003] text-[#FFF9F2]">
      <header className="flex items-center justify-between px-5 py-4 md:px-8">
        <a href="#landing" className="text-sm font-semibold tracking-tight">
          Drift.
          <span className="mt-1 block text-[10px] font-medium tracking-[0.22em] text-[#D9C4AA]">
            PRODUCTION DESK
          </span>
        </a>
        <nav className="flex gap-4 text-sm text-[#D9C4AA]">
          {(
            [
              ['desk', '操作台'],
              ['settings', '工具设置'],
              ['outputs', '输出记录'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={view === id ? 'text-[#FFF9F2]' : 'hover:text-[#FFF9F2]'}
            >
              {label}
            </button>
          ))}
        </nav>
      </header>

      {view === 'settings' ? (
        <SettingsPanel
          keys={keys}
          drafts={keyDraft}
          onDraft={(capability, value) =>
            setKeyDraft((currentDraft) => ({ ...currentDraft, [capability]: value }))
          }
          onSave={saveKey}
          onClear={clearKey}
        />
      ) : null}

      {view === 'outputs' ? <OutputsPanel items={outputs} /> : null}

      {view === 'desk' ? (
        <main className="px-5 pb-10 md:px-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <h1 className="text-5xl leading-none font-normal tracking-tight md:text-7xl">镜头工作台</h1>
              <p className="mt-3 max-w-xl text-sm text-[#D9C4AA]">
                从任意模块开始，按这个镜头的需要组合流程。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="text-[#D9C4AA]">
                当前镜头
                <select
                  value={shot.id}
                  onChange={(event) => setShotId(event.target.value)}
                  className="ml-2 rounded-full border border-[#D9C4AA]/40 bg-[#321C04] px-3 py-1.5 text-[#FFF9F2]"
                >
                  {shots.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => {
                  const next = emptyShot(shots.length + 1)
                  setShots((items) => [...items, next])
                  setTimeline((current) => withShot(current, next.id))
                  setShotId(next.id)
                }}
                className="inline-flex items-center gap-1 rounded-full border border-[#D9C4AA]/40 px-3 py-1.5"
              >
                <Plus size={14} />
                新建镜头
              </button>
              <span className="text-[#D9C4AA]">{recordedCount} / 5 个模块已记录</span>
            </div>
          </div>

          <div className="mt-8 flex gap-3 overflow-x-auto pb-2">
            {modules.map((item) => {
              const Icon = moduleIcon[item.id]
              const active = item.id === moduleId
              const done = shot.recorded.includes(item.id)
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setModuleId(item.id)
                    setNotice('')
                  }}
                  className={`relative min-w-[180px] flex-1 rounded-2xl border bg-[#321C04] p-4 text-left ${
                    active ? 'border-[#F6E4CF]' : 'border-[#D9C4AA]/25'
                  }`}
                >
                  {active ? (
                    <span className="absolute top-3 right-3 text-[10px] tracking-wide text-[#F6E4CF]">使用中</span>
                  ) : null}
                  {done ? <span className="absolute top-3 left-3 h-1.5 w-1.5 rounded-full bg-[#F6E4CF]" /> : null}
                  <span className="text-[10px] tracking-[0.18em] text-[#D9C4AA]">{item.eyebrow}</span>
                  <Icon className="mt-6 text-[#F6E4CF]" size={22} strokeWidth={1.5} />
                  <span className="mt-4 block text-base">{item.title}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[#D9C4AA]">{item.subtitle}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <section className="rounded-2xl border border-[#D9C4AA]/25 bg-[#321C04] p-5 md:p-6">
              <p className="text-[10px] tracking-[0.18em] text-[#D9C4AA]">MODULE / {current.eyebrow}</p>
              <h2 className="mt-2 text-3xl font-normal">{current.title}</h2>
              <p className="mt-2 max-w-2xl text-sm text-[#D9C4AA]">{current.blurb}</p>

              <div className="mt-5 rounded-xl border border-[#D9C4AA]/20 bg-[#1F1003] p-4">
                <p className="text-sm">
                  {modules[0] &&
                    (['script', 'image', 'video', 'speech'] as Capability[])
                      .map((item) => `${capabilityLabel[item]}：${keys[item] ? '已配置' : '未配置'}`)
                      .join(' · ')}
                </p>
                <p className="mt-1 text-xs text-[#D9C4AA]">模型权限以实际调用为准。这里不显示密钥。</p>
                <button type="button" onClick={() => setView('settings')} className="mt-3 text-sm text-[#F6E4CF]">
                  去配置
                </button>
              </div>

              <ModuleFields shot={shot} moduleId={moduleId} onChange={updateShot} />
              {moduleId === 'generate' ? (
                <Timeline shots={shots} timeline={timeline} onChange={setTimeline} />
              ) : null}

              <label className="mt-4 block text-sm text-[#D9C4AA]">
                对这一步写下要求
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={4}
                  className="mt-2 w-full resize-none rounded-xl border border-[#D9C4AA]/20 bg-[#1F1003] px-3 py-3 text-[#FFF9F2] outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => setDraft(current.suggestion)}
                className="mt-3 rounded-lg border border-[#D9C4AA]/30 px-3 py-2 text-left text-sm text-[#D9C4AA]"
              >
                {current.suggestion}
              </button>
              {notice ? <p className="mt-3 text-sm text-[#F6E4CF]">{notice}</p> : null}
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={runModule}
                  className="rounded-full bg-[#F6E4CF] px-5 py-2.5 text-sm font-medium text-[#321C04]"
                >
                  {moduleId === 'analyze'
                    ? '保存选题'
                    : moduleId === 'plan'
                      ? '生成文案'
                      : moduleId === 'assets'
                        ? '生成关键帧'
                        : moduleId === 'prompt'
                          ? '保存提示词'
                          : '生成镜头'}
                </button>
                {moduleId === 'generate' ? (
                  <button
                    type="button"
                    onClick={() => {
                      const missing = missingPieces(shots, timeline.picture)
                      if (missing.length > 0) {
                        setNotice(`${missing.join('；')}。不导出半成品。`)
                        return
                      }
                      const { summary, srt } = describeExport(shots, timeline)
                      setOutputs((items) => [
                        {
                          id: `${Date.now()}`,
                          shotName: '成片',
                          kind: '成片',
                          text: summary,
                          files: [
                            { name: '成片说明.txt', content: summary, mime: 'text/plain' },
                            { name: '字幕.srt', content: srt, mime: 'application/x-subrip' },
                          ],
                        },
                        ...items.filter((item) => item.kind !== '成片'),
                      ])
                      setNotice('成片已按时间线导出，字幕文件可单独下载。')
                    }}
                    className="rounded-full bg-[#D9C4AA] px-5 py-2.5 text-sm font-medium text-[#321C04]"
                  >
                    导出成片
                  </button>
                ) : null}
              </div>
            </section>

            <aside className="rounded-2xl border border-[#D9C4AA]/25 bg-[#321C04] p-5">
              <h2 className="text-sm">工具入口</h2>
              <button type="button" onClick={() => setView('settings')} className="mt-4 block text-sm text-[#F6E4CF]">
                密钥配置
              </button>
              <p className="mt-4 text-xs leading-relaxed text-[#D9C4AA]">
                可以把其他模块里已确认的记录一起带上，不会自动提交。
              </p>
              <button
                type="button"
                onClick={() => setPreviewOpen((open) => !open)}
                className="mt-4 text-sm text-[#FFF9F2]"
              >
                预览将要带上的内容
              </button>
              {previewOpen ? (
                <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-[#1F1003] p-3 text-xs leading-relaxed text-[#D9C4AA]">
                  {preview}
                </pre>
              ) : null}
              <button type="button" onClick={() => setView('outputs')} className="mt-4 block text-sm text-[#D9C4AA]">
                查看当前及其他镜头的输出
              </button>
            </aside>
          </div>
        </main>
      ) : null}
    </div>
  )
}

function ModuleFields({
  shot,
  moduleId,
  onChange,
}: {
  shot: Shot
  moduleId: ModuleId
  onChange: (patch: Partial<Shot>, mark?: ModuleId) => void
}) {
  if (moduleId === 'analyze') {
    return (
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Field label="时长（秒）" value={shot.duration} onChange={(duration) => onChange({ duration })} />
        <label className="text-xs text-[#D9C4AA]">
          画幅
          <select
            value={shot.ratio}
            onChange={(event) => onChange({ ratio: event.target.value as Shot['ratio'] })}
            className="mt-1 w-full rounded-lg border border-[#D9C4AA]/20 bg-[#1F1003] px-3 py-2 text-sm text-[#FFF9F2]"
          >
            <option value="9:16">9:16</option>
            <option value="16:9">16:9</option>
          </select>
        </label>
        <Field label="风格" value={shot.style} onChange={(style) => onChange({ style })} />
      </div>
    )
  }
  if (moduleId === 'plan' && (shot.script || shot.storyboard)) {
    return (
      <div className="mt-4 space-y-2 text-sm leading-relaxed text-[#FFF9F2]">
        {shot.script ? <p>{shot.script}</p> : null}
        {shot.storyboard ? <p className="text-[#D9C4AA]">{shot.storyboard}</p> : null}
      </div>
    )
  }
  if (moduleId === 'assets' && shot.frameNote) {
    return <p className="mt-4 text-sm text-[#D9C4AA]">{shot.frameNote}</p>
  }
  if (moduleId === 'prompt') {
    return (
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="运镜" value={shot.camera} onChange={(camera) => onChange({ camera })} />
        <p className="rounded-lg border border-[#D9C4AA]/20 px-3 py-2 text-sm text-[#D9C4AA]">
          估算：视频按次计费。密钥未配置时不提交。
        </p>
      </div>
    )
  }
  if (moduleId === 'generate' && (shot.videoNote || shot.voiceNote)) {
    return (
      <div className="mt-4 space-y-2 text-sm text-[#D9C4AA]">
        {shot.videoNote ? <p>{shot.videoNote}</p> : null}
        {shot.voiceNote ? <p>{shot.voiceNote}</p> : null}
      </div>
    )
  }
  return null
}

function Field({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="text-xs text-[#D9C4AA]">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-[#D9C4AA]/20 bg-[#1F1003] px-3 py-2 text-sm text-[#FFF9F2] outline-none"
      />
    </label>
  )
}

function SettingsPanel({
  keys,
  drafts,
  onDraft,
  onSave,
  onClear,
}: {
  keys: Record<Capability, string>
  drafts: Record<Capability, string>
  onDraft: (capability: Capability, value: string) => void
  onSave: (capability: Capability) => void
  onClear: (capability: Capability) => void
}) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-8 md:px-8">
      <h1 className="text-4xl font-normal">工具设置</h1>
      <p className="mt-2 text-sm text-[#D9C4AA]">四类密钥只留在这一页。保存后只显示末四位。</p>
      <div className="mt-6 space-y-4">
        {(Object.keys(capabilityLabel) as Capability[]).map((capability) => (
          <div key={capability} className="rounded-2xl border border-[#D9C4AA]/25 bg-[#321C04] p-4">
            <div className="flex items-center justify-between gap-3">
              <p>{capabilityLabel[capability]}</p>
              <p className="text-sm text-[#D9C4AA]">{mask(keys[capability])}</p>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="password"
                value={drafts[capability]}
                onChange={(event) => onDraft(capability, event.target.value)}
                placeholder="填入密钥"
                className="min-w-0 flex-1 rounded-lg border border-[#D9C4AA]/20 bg-[#1F1003] px-3 py-2 text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => onSave(capability)}
                className="rounded-full bg-[#F6E4CF] px-4 py-2 text-sm text-[#321C04]"
              >
                保存
              </button>
              <button type="button" onClick={() => onClear(capability)} className="text-sm text-[#D9C4AA]">
                清空
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}

function downloadFile(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: mime }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

function OutputsPanel({ items }: { items: OutputItem[] }) {
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <h1 className="text-4xl font-normal">输出记录</h1>
      {items.length === 0 ? (
        <p className="mt-4 text-sm text-[#D9C4AA]">还没有输出。在操作台确认一步之后，会出现在这里。</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-2xl border border-[#D9C4AA]/25 bg-[#321C04] p-4">
              <p className="text-xs tracking-wide text-[#D9C4AA]">
                {item.shotName} · {item.kind}
              </p>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{item.text}</p>
              {item.files?.map((file) => (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => downloadFile(file.name, file.content, file.mime)}
                  className="mt-3 mr-3 text-sm text-[#F6E4CF]"
                >
                  下载{file.name}
                </button>
              ))}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
