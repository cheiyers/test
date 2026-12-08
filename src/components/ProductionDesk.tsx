import { useEffect, useMemo, useRef, useState } from 'react'
import { Clapperboard, Code2, Image, MessageSquare, Plus, Scan } from 'lucide-react'
import { deleteMedia, getMedia, putMedia } from '../media.ts'
import { claimTask, resumeRunning, taskKey, type Step, type Task } from '../studio.ts'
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
  frameMediaId: string
  videoMediaId: string
  voiceMediaId: string
  library: MediaWork[]
  scriptConfirmed: boolean
  storyboardConfirmed: boolean
  frameConfirmed: boolean
  frameStale: boolean
  videoStale: boolean
  voiceStale: boolean
  recorded: ModuleId[]
}

type MediaRole = 'frame' | 'video' | 'voice'

type MediaWork = {
  id: string
  name: string
  mime: string
  role: MediaRole
}

type OutputItem = {
  id: string
  shotName: string
  kind: string
  text: string
  mediaId?: string
  mediaMime?: string
  files?: Array<{ name: string; content: string; mime: string }>
}

type SavedDesk = {
  shots: Shot[]
  shotId: string
  timeline: TimelineState
  outputs: OutputItem[]
  tasks: Task[]
  notice: string
}

function initialDesk(): SavedDesk {
  try {
    const raw = localStorage.getItem('drift-desk')
    if (raw) {
      const data = JSON.parse(raw) as SavedDesk
      if (Array.isArray(data.shots) && data.shots.length > 0 && data.timeline?.clips) {
        const { tasks, resumed } = resumeRunning(data.tasks ?? [])
        let timeline = data.timeline
        const shots = data.shots.map((shot) =>
          resumed.filter((task) => task.shotId === shot.id).reduce(applyTask, hydrateShot(shot)),
        )
        for (const task of resumed) {
          if (task.step === 'video' && timeline.clips[task.shotId]) {
            timeline = {
              ...timeline,
              clips: { ...timeline.clips, [task.shotId]: recordGeneration(timeline.clips[task.shotId]) },
            }
          }
        }
        const notice = resumed.length
          ? `已用任务号 ${resumed.map((task) => task.externalId).join('、')} 继续查询，没有新建提交。`
          : ''
        return { shots, shotId: data.shotId, timeline, outputs: data.outputs ?? [], tasks, notice }
      }
    }
  } catch {
    // 忽略损坏的本地记录，从第一个镜头重新开始。
  }
  const shot = emptyShot(1)
  return { shots: [shot], shotId: shot.id, timeline: emptyTimeline(shot.id), outputs: [], tasks: [], notice: '' }
}

function hydrateShot(shot: Shot): Shot {
  return {
    ...shot,
    frameMediaId: shot.frameMediaId ?? '',
    videoMediaId: shot.videoMediaId ?? '',
    voiceMediaId: shot.voiceMediaId ?? '',
    library: shot.library ?? [],
    scriptConfirmed: shot.scriptConfirmed ?? false,
    storyboardConfirmed: shot.storyboardConfirmed ?? false,
    frameConfirmed: shot.frameConfirmed ?? false,
    frameStale: shot.frameStale ?? false,
    videoStale: shot.videoStale ?? false,
    voiceStale: shot.voiceStale ?? false,
    recorded: shot.recorded ?? [],
  }
}

function applyTask(shot: Shot, task: Task): Shot {
  if (task.step === 'script') return { ...shot, script: task.result }
  if (task.step === 'storyboard') return { ...shot, storyboard: task.result }
  if (task.step === 'frame') return { ...shot, frameNote: task.result, frameStale: false }
  if (task.step === 'video') return { ...shot, videoNote: task.result, videoStale: false }
  if (task.step === 'voice') return { ...shot, voiceNote: task.result, voiceStale: false }
  return shot
}

const staleFlags = {
  frameConfirmed: false,
  frameStale: true,
  videoStale: true,
  voiceStale: true,
} as const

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

const stepLabel: Record<Step, string> = {
  script: '文案',
  storyboard: '分镜',
  frame: '关键帧',
  video: '镜头视频',
  voice: '配音',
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
    frameMediaId: '',
    videoMediaId: '',
    voiceMediaId: '',
    library: [],
    scriptConfirmed: false,
    storyboardConfirmed: false,
    frameConfirmed: false,
    frameStale: false,
    videoStale: false,
    voiceStale: false,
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
  const [tasks, setTasks] = useState<Task[]>(desk.tasks)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [notice, setNotice] = useState(desk.notice)
  const pendingKeys = useRef(new Set<string>())
  const inflightSteps = useRef(new Set<string>())

  useEffect(() => {
    const stored = { shots, shotId, timeline, outputs, tasks }
    localStorage.setItem('drift-desk', JSON.stringify(stored))
  }, [shots, shotId, timeline, outputs, tasks])

  const shot = shots.find((item) => item.id === shotId) ?? shots[0]
  const current = modules.find((item) => item.id === moduleId) ?? modules[1]
  const recordedCount = shot.recorded.length
  const targetSeconds = Number(shots[0]?.duration) || 0
  const usedSeconds = timeline.picture.reduce((sum, id) => {
    const clip = timeline.clips[id]
    return sum + (clip ? Math.max(0, clip.outPoint - clip.inPoint) : 0)
  }, 0)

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

  const retireCut = () => {
    setOutputs((items) =>
      items.map((item) =>
        item.kind === '成片'
          ? { ...item, text: '这条成片已过期，不能再当作当前成片下载。', files: undefined }
          : item,
      ),
    )
  }

  const updateShot = (patch: Partial<Shot>, mark?: ModuleId) => {
    const upstream = ['brief', 'duration', 'ratio', 'style', 'prompt', 'camera'] as const
    setShots((currentShots) =>
      currentShots.map((item) => {
        if (item.id !== shot.id) return item
      const changed = upstream.some((key) => key in patch && patch[key] !== item[key])
      const scriptChanged = 'script' in patch && patch.script !== item.script
      const storyboardChanged = 'storyboard' in patch && patch.storyboard !== item.storyboard
      const frameChanged = 'frameNote' in patch && patch.frameNote !== item.frameNote
      const recorded = mark && !item.recorded.includes(mark) ? [...item.recorded, mark] : item.recorded
      const expired =
        (changed || scriptChanged) && (item.frameNote || item.videoNote || item.voiceNote || item.scriptConfirmed)
          ? { ...staleFlags, scriptConfirmed: false, storyboardConfirmed: false }
          : null
      if (expired) retireCut()
      let next: Shot = { ...item, ...patch, ...expired, recorded }
      if (storyboardChanged && item.storyboardConfirmed && !expired) {
        next = { ...next, storyboardConfirmed: false, frameConfirmed: false, frameStale: true, videoStale: true }
        if (item.frameNote || item.videoNote) retireCut()
      }
      if (frameChanged && item.frameConfirmed && !expired) {
        next = { ...next, frameConfirmed: false, videoStale: true }
        if (item.videoNote) retireCut()
      }
      return next
      }),
    )
  }

  const finishTask = (shotIdNow: string, task: Task) => {
    inflightSteps.current.delete(`${shotIdNow}:${task.step}`)
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status: '成功' } : item)))
    setShots((current) => current.map((item) => (item.id === shotIdNow ? applyTask(item, task) : item)))
    if (task.step === 'video') {
      setTimeline((current) => {
        const clip = current.clips[shotIdNow]
        if (!clip) return current
        return { ...current, clips: { ...current.clips, [shotIdNow]: recordGeneration(clip) } }
      })
    }
    addOutput(stepLabel[task.step], `${task.result}\n任务号 ${task.externalId}`)
    setNotice(`任务号 ${task.externalId} 已成功。`)
  }

  const submit = (step: Step, capability: Capability | null, input: string) => {
    if (capability && !keys[capability]) {
      setNotice(`${capabilityLabel[capability]}还没有密钥。先到工具设置填写。`)
      return false
    }
    const key = taskKey(shot.id, step, input)
    const stepLock = `${shot.id}:${step}`
    const inflight =
      inflightSteps.current.has(stepLock) ||
      tasks.some((task) => task.shotId === shot.id && task.step === step && (task.status === '排队' || task.status === '运行'))
    if (inflight || pendingKeys.current.has(key)) {
      setNotice('这一步正在查询，不会再次提交。')
      return false
    }
    const claimed = claimTask(tasks, { shotId: shot.id, step, key, result: input })
    if (!claimed.created) {
      setNotice(`同一输入已经提交过，任务号 ${claimed.task.externalId}，不会再次提交。`)
      return false
    }
    pendingKeys.current.add(key)
    inflightSteps.current.add(stepLock)
    setTasks(claimed.tasks)
    setNotice(`已记下任务号 ${claimed.task.externalId}，正在查询。`)
    window.setTimeout(() => finishTask(shot.id, claimed.task), 700)
    return true
  }

  const addOutput = (kind: string, text: string) => {
    setOutputs((items) => [{ id: `${Date.now()}`, shotName: shot.name, kind, text }, ...items])
  }

  const runModule = () => {
    const text = draft.trim()
    if (moduleId === 'analyze') {
      updateShot(
        {
          brief: text || shot.brief || '一条安静的雨夜街道短片',
          style: shot.style || '暖色，手持轻晃',
        },
        'analyze',
      )
      setNotice('选题已保存。改过选题、风格或画幅后，下游会标为过期。')
      setDraft('')
      return
    }
    if (moduleId === 'prompt') {
      const prompt = text || shot.prompt || '慢推，雨丝落在霓虹上，人物保持静止。'
      updateShot({ prompt, camera: shot.camera || '慢推' }, 'prompt')
      setNotice('提示词已保存。估算按次计费，密钥未配置时不提交视频。')
      setDraft('')
      return
    }
    if (moduleId === 'plan') {
      const script = text || shot.script || '雨还在下。你不用一次想完所有镜头，先把这一条走完。'
      if (!submit('script', 'script', script)) return
      updateShot({ scriptConfirmed: false, storyboardConfirmed: false, ...staleFlags }, 'plan')
      if (shot.videoNote || shot.voiceNote) retireCut()
      setDraft('')
      return
    }
    if (moduleId === 'assets') {
      if (!shot.storyboardConfirmed) {
        setNotice('分镜还没确认，不能生成关键帧。')
        return
      }
      const frame = text || shot.frameNote || '雨夜街道的关键帧，暖色灯光，人物站在画面左侧。'
      if (!submit('frame', 'image', frame)) return
      updateShot({ ...staleFlags }, 'assets')
      setDraft('')
      return
    }
    if (!shot.frameConfirmed || shot.frameStale) {
      setNotice('关键帧未确认，不能提交这个镜头的视频。')
      return
    }
    const video = text || shot.prompt || '当前镜头视频。同一输入不会再次提交。'
    if (!submit('video', 'video', video)) return
    updateShot({ videoStale: true }, 'generate')
    setDraft('')
  }

  const runStoryboard = () => {
    if (!shot.scriptConfirmed) {
      setNotice('文案还没确认，不能生成分镜。')
      return
    }
    const board = draft.trim() || shot.storyboard || '镜头 1：街道远景，雨丝和霓虹。旁白进入。时长 8 秒。'
    if (!submit('storyboard', 'script', board)) return
    updateShot({ storyboardConfirmed: false, ...staleFlags }, 'plan')
  }

  const runVoice = () => {
    if (!shot.scriptConfirmed) {
      setNotice('文案还没确认，不能生成配音。')
      return
    }
    submit('voice', 'speech', shot.script)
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
    <div className="min-h-screen bg-[#0B0F16] text-[#F4EFE6]">
      <header className="flex items-center justify-between px-5 py-4 md:px-8">
        <a href="#landing" className="text-sm font-semibold tracking-tight">
          <span
            className="text-2xl leading-none text-[#F4EFE6]"
            style={{ fontFamily: "'Instrument Serif', serif", fontStyle: 'italic', letterSpacing: '0.14em' }}
          >
            BUILDER
          </span>
          <span className="mt-1 block text-[10px] font-medium tracking-[0.22em] text-[#A9B4C6]">
            PRODUCTION DESK
          </span>
        </a>
        <nav className="flex gap-4 text-sm text-[#A9B4C6]">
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
              className={view === id ? 'text-[#F4EFE6]' : 'hover:text-[#F4EFE6]'}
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
              <p className="mt-3 max-w-xl text-sm text-[#A9B4C6]">
                从任意模块开始，按这个镜头的需要组合流程。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="text-[#A9B4C6]">
                当前镜头
                <select
                  value={shot.id}
                  onChange={(event) => setShotId(event.target.value)}
                  className="ml-2 rounded-full border border-[#A9B4C6]/40 bg-[#151A24] px-3 py-1.5 text-[#F4EFE6]"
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
                className="inline-flex items-center gap-1 rounded-full border border-[#A9B4C6]/40 px-3 py-1.5"
              >
                <Plus size={14} />
                新建镜头
              </button>
              <span className="text-[#A9B4C6]">{recordedCount} / 5 个模块已记录</span>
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
                  className={`relative min-w-[180px] flex-1 rounded-2xl border bg-[#151A24] p-4 text-left ${
                    active ? 'border-[#E4C48A]' : 'border-[#A9B4C6]/20'
                  }`}
                >
                  {active ? (
                    <span className="absolute top-3 right-3 text-[10px] tracking-wide text-[#E4C48A]">使用中</span>
                  ) : null}
                  {done ? <span className="absolute top-3 left-3 h-1.5 w-1.5 rounded-full bg-[#E4C48A]" /> : null}
                  <span className="text-[10px] tracking-[0.18em] text-[#A9B4C6]">{item.eyebrow}</span>
                  <Icon className={`mt-6 ${active ? 'text-[#E4C48A]' : 'text-[#F4EFE6]'}`} size={22} strokeWidth={1.5} />
                  <span className="mt-4 block text-base">{item.title}</span>
                  <span className="mt-1 block text-xs leading-relaxed text-[#A9B4C6]">{item.subtitle}</span>
                </button>
              )
            })}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
            <section className="rounded-2xl border border-[#A9B4C6]/25 bg-[#151A24] p-5 md:p-6">
              <p className="text-[10px] tracking-[0.18em] text-[#A9B4C6]">MODULE / {current.eyebrow}</p>
              <h2 className="mt-2 text-3xl font-normal">{current.title}</h2>
              <p className="mt-2 max-w-2xl text-sm text-[#A9B4C6]">{current.blurb}</p>

              <div className="mt-5 rounded-xl border border-[#A9B4C6]/20 bg-[#0B0F16] p-4">
                <p className="text-sm">
                  {modules[0] &&
                    (['script', 'image', 'video', 'speech'] as Capability[])
                      .map((item) => `${capabilityLabel[item]}：${keys[item] ? '已配置' : '未配置'}`)
                      .join(' · ')}
                </p>
                <p className="mt-1 text-xs text-[#A9B4C6]">模型权限以实际调用为准。这里不显示密钥。</p>
                <button type="button" onClick={() => setView('settings')} className="mt-3 text-sm text-[#E4C48A]">
                  去配置
                </button>
              </div>

              <ModuleFields shot={shot} moduleId={moduleId} onChange={updateShot} />
              <ResultPanel
                moduleId={moduleId}
                shot={shot}
                tasks={tasks}
                onChange={updateShot}
                onNotice={setNotice}
                onUseVideo={() => {
                  setTimeline((current) => {
                    const clip = current.clips[shot.id]
                    if (!clip) return current
                    return { ...current, clips: { ...current.clips, [shot.id]: recordGeneration(clip) } }
                  })
                }}
                onUploaded={(kind, text, mediaId, mediaMime) => {
                  setOutputs((items) => [
                    { id: `${Date.now()}`, shotName: shot.name, kind, text, mediaId, mediaMime },
                    ...items,
                  ])
                }}
              />
              {moduleId === 'generate' ? (
                <Timeline shots={shots} timeline={timeline} onChange={setTimeline} />
              ) : null}

              <label className="mt-4 block text-sm text-[#A9B4C6]">
                对这一步写下要求
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  rows={4}
                  className="mt-2 w-full resize-none rounded-xl border border-[#A9B4C6]/20 bg-[#0B0F16] px-3 py-3 text-[#F4EFE6] outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => setDraft(current.suggestion)}
                className="mt-3 rounded-lg border border-[#A9B4C6]/30 px-3 py-2 text-left text-sm text-[#A9B4C6]"
              >
                {current.suggestion}
              </button>
              {usedSeconds > targetSeconds ? (
                <p className="mt-3 text-sm text-[#E4C48A]">
                  镜头时长之和 {usedSeconds.toFixed(1)} 秒，超出目标 {targetSeconds} 秒，仍可继续。
                </p>
              ) : null}
              {notice ? <p className="mt-3 text-sm text-[#E4C48A]">{notice}</p> : null}
              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={runModule}
                  className="rounded-full bg-[#E4C48A] px-5 py-2.5 text-sm font-medium text-[#1A140C]"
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
                {moduleId === 'plan' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        if (!shot.script) {
                          setNotice('还没有文案，不能确认。')
                          return
                        }
                        updateShot({ scriptConfirmed: true })
                        setNotice('文案已确认。现在可以生成分镜。')
                      }}
                      className="rounded-full border border-[#E4C48A]/50 px-5 py-2.5 text-sm font-medium text-[#F4EFE6]"
                    >
                      确认文案
                    </button>
                    <button
                      type="button"
                      onClick={runStoryboard}
                      className="rounded-full border border-[#E4C48A]/50 px-5 py-2.5 text-sm font-medium text-[#F4EFE6]"
                    >
                      生成分镜
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!shot.storyboard) {
                          setNotice('还没有分镜，不能确认。')
                          return
                        }
                        updateShot({ storyboardConfirmed: true })
                        setNotice('分镜已确认。现在可以生成关键帧。')
                      }}
                      className="rounded-full border border-[#E4C48A]/50 px-5 py-2.5 text-sm font-medium text-[#F4EFE6]"
                    >
                      确认分镜
                    </button>
                  </>
                ) : null}
                {moduleId === 'assets' ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (!shot.frameNote || shot.frameStale) {
                        setNotice('还没有可确认的关键帧。')
                        return
                      }
                      updateShot({ frameConfirmed: true, frameStale: false })
                      setNotice('关键帧已确认。现在可以生成镜头视频。')
                    }}
                    className="rounded-full border border-[#E4C48A]/50 px-5 py-2.5 text-sm font-medium text-[#F4EFE6]"
                  >
                    确认关键帧
                  </button>
                ) : null}
                {moduleId === 'generate' ? (
                  <button
                    type="button"
                    onClick={runVoice}
                    className="rounded-full border border-[#E4C48A]/50 px-5 py-2.5 text-sm font-medium text-[#F4EFE6]"
                  >
                    生成配音
                  </button>
                ) : null}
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
                    className="rounded-full border border-[#E4C48A]/50 px-5 py-2.5 text-sm font-medium text-[#F4EFE6]"
                  >
                    导出成片
                  </button>
                ) : null}
              </div>
            </section>

            <aside className="rounded-2xl border border-[#A9B4C6]/25 bg-[#151A24] p-5">
              <h2 className="text-sm">工具入口</h2>
              <button type="button" onClick={() => setView('settings')} className="mt-4 block text-sm text-[#E4C48A]">
                密钥配置
              </button>
              <p className="mt-4 text-xs leading-relaxed text-[#A9B4C6]">
                可以把其他模块里已确认的记录一起带上，不会自动提交。
              </p>
              <button
                type="button"
                onClick={() => setPreviewOpen((open) => !open)}
                className="mt-4 text-sm text-[#F4EFE6]"
              >
                预览将要带上的内容
              </button>
              {previewOpen ? (
                <pre className="mt-3 whitespace-pre-wrap rounded-xl bg-[#0B0F16] p-3 text-xs leading-relaxed text-[#A9B4C6]">
                  {preview}
                </pre>
              ) : null}
              <button type="button" onClick={() => setView('outputs')} className="mt-4 block text-sm text-[#A9B4C6]">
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
        <label className="text-xs text-[#A9B4C6]">
          画幅
          <select
            value={shot.ratio}
            onChange={(event) => onChange({ ratio: event.target.value as Shot['ratio'] })}
            className="mt-1 w-full rounded-lg border border-[#A9B4C6]/20 bg-[#0B0F16] px-3 py-2 text-sm text-[#F4EFE6]"
          >
            <option value="9:16">9:16</option>
            <option value="16:9">16:9</option>
          </select>
        </label>
        <Field label="风格" value={shot.style} onChange={(style) => onChange({ style })} />
      </div>
    )
  }
  if (moduleId === 'plan') {
    return (
      <div className="mt-4 space-y-3 text-sm leading-relaxed">
        <p className="text-xs text-[#A9B4C6]">
          文案{shot.scriptConfirmed ? '已确认' : '未确认'} · 分镜{shot.storyboardConfirmed ? '已确认' : '未确认'}
          {shot.videoStale || shot.voiceStale || shot.frameStale ? ' · 下游已过期' : ''}
        </p>
      </div>
    )
  }
  if (moduleId === 'prompt') {
    return (
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <Field label="运镜" value={shot.camera} onChange={(camera) => onChange({ camera })} />
        <p className="rounded-lg border border-[#A9B4C6]/20 px-3 py-2 text-sm text-[#A9B4C6]">
          估算：视频按次计费。密钥未配置时不提交。
        </p>
      </div>
    )
  }
  return null
}

function ResultPanel({
  moduleId,
  shot,
  tasks,
  onChange,
  onNotice,
  onUseVideo,
  onUploaded,
}: {
  moduleId: ModuleId
  shot: Shot
  tasks: Task[]
  onChange: (patch: Partial<Shot>, mark?: ModuleId) => void
  onNotice: (message: string) => void
  onUseVideo: () => void
  onUploaded: (kind: string, text: string, mediaId: string, mediaMime: string) => void
}) {
  const slots = resultSlots(moduleId, shot, onChange)
  const upload = async (file: File) => {
    const role = mediaRole(file.type)
    if (!role) {
      onNotice('这个文件看不了。请上传图片、视频或音频。')
      return
    }
    if (file.size > 20 * 1024 * 1024) {
      onNotice('文件超过 20MB，先换小一点的。')
      return
    }
    const id = `work-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    await putMedia(id, file)
    const item: MediaWork = { id, name: file.name, mime: file.type, role }
    const library = [...shot.library, item]
    if (role === 'frame') {
      onChange(
        { library, frameMediaId: id, frameNote: file.name, frameStale: false, frameConfirmed: false },
        'assets',
      )
    } else if (role === 'video') {
      onChange({ library, videoMediaId: id, videoNote: file.name, videoStale: false }, 'assets')
      onUseVideo()
    } else {
      onChange({ library, voiceMediaId: id, voiceNote: file.name, voiceStale: false }, 'assets')
    }
    onUploaded('上传的作品', file.name, id, file.type)
    onNotice(`已放进素材，可以直接看：${file.name}`)
  }
  const removeWork = (item: MediaWork) => {
    void deleteMedia(item.id)
    const patch: Partial<Shot> = { library: shot.library.filter((work) => work.id !== item.id) }
    if (shot.frameMediaId === item.id) {
      patch.frameMediaId = ''
      if (shot.frameNote === item.name) patch.frameNote = ''
    }
    if (shot.videoMediaId === item.id) {
      patch.videoMediaId = ''
      if (shot.videoNote === item.name) patch.videoNote = ''
    }
    if (shot.voiceMediaId === item.id) {
      patch.voiceMediaId = ''
      if (shot.voiceNote === item.name) patch.voiceNote = ''
    }
    onChange(patch)
  }
  return (
    <div className="mt-5 space-y-3">
      {moduleId === 'assets' ? (
        <div className="rounded-xl border border-[#A9B4C6]/25 bg-[#0B0F16] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[10px] tracking-[0.18em] text-[#A9B4C6]">自己的作品</p>
            <label className="cursor-pointer rounded-full bg-[#E4C48A] px-4 py-2 text-sm text-[#1A140C]">
              上传
              <input
                type="file"
                accept="image/*,video/*,audio/*"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  if (file) void upload(file)
                }}
              />
            </label>
          </div>
          <p className="mt-2 text-xs leading-relaxed text-[#A9B4C6]">
            图片归到关键帧，视频归到镜头视频，音频归到配音。上传后可以在对应结果里直接看。
          </p>
          {shot.library.length > 0 ? (
            <ul className="mt-3 space-y-3">
              {shot.library.map((item) => (
                <li key={item.id} className="rounded-lg border border-[#A9B4C6]/15 bg-[#151A24] p-3">
                  <div className="flex items-center justify-between gap-3">
                    <p className="text-sm">{item.name}</p>
                    <button type="button" onClick={() => removeWork(item)} className="text-xs text-[#A9B4C6]">
                      移除
                    </button>
                  </div>
                  <MediaView id={item.id} mime={item.mime} name={item.name} />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {slots.map((slot) => {
        const task = slot.step ? tasks.find((item) => item.shotId === shot.id && item.step === slot.step) : undefined
        const running = task?.status === '排队' || task?.status === '运行'
        const shown = running && task ? task.result : slot.value
        return (
          <div key={slot.title} className="rounded-xl border border-[#E4C48A]/35 bg-[#0B0F16] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] tracking-[0.18em] text-[#A9B4C6]">调用结果 · {slot.title}</p>
              <p className="text-xs text-[#E4C48A]">{callStatus(task, slot.stale)}</p>
            </div>
            <p className="mt-2 text-xs leading-relaxed text-[#A9B4C6]">
              {running
                ? '这一步正在查询。结果回来之后，可以在下面改。'
                : task
                  ? '这是这次调用留下的结果，可以直接改。改动留在这个镜头里，不会自动再次调用。'
                  : '这一步还没有调用外部接口。提交后，结果会留在这里。'}
            </p>
            {!running && (shown || slot.mediaId) ? (
              <div className="mt-3 rounded-lg border border-[#E4C48A]/25 bg-[#151A24] p-3">
                <p className="text-[10px] tracking-[0.18em] text-[#E4C48A]">完成的作品</p>
                {slot.mediaId ? (
                  <MediaView id={slot.mediaId} mime={slot.mediaMime || ''} name={shown || slot.title} />
                ) : (
                  <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{shown}</p>
                )}
              </div>
            ) : null}
            <textarea
              value={shown}
              readOnly={Boolean(running)}
              rows={4}
              placeholder="提交后，结果出现在这里。"
              onChange={(event) => slot.onChange(event.target.value)}
              className="mt-3 w-full resize-none rounded-lg border border-[#A9B4C6]/20 bg-[#151A24] px-3 py-2 text-sm text-[#F4EFE6] outline-none read-only:opacity-70"
            />
          </div>
        )
      })}
    </div>
  )
}

function callStatus(task: Task | undefined, stale?: boolean) {
  if (!task) return '未调用'
  const staleMark = stale && task.status === '成功' ? ' · 已过期' : ''
  if (task.status === '排队' || task.status === '运行' || task.status === '成功') {
    return `${task.status} · 任务号 ${task.externalId}${staleMark}`
  }
  return `${task.status} · 任务号 ${task.externalId}`
}

function resultSlots(
  moduleId: ModuleId,
  shot: Shot,
  onChange: (patch: Partial<Shot>) => void,
): Array<{
  title: string
  step: Step | null
  value: string
  stale?: boolean
  mediaId?: string
  mediaMime?: string
  onChange: (value: string) => void
}> {
  const mediaFor = (role: MediaRole) => shot.library.find((item) => item.id === mediaIdFor(shot, role))
  if (moduleId === 'analyze') {
    return [{ title: '选题', step: null, value: shot.brief, onChange: (brief) => onChange({ brief }) }]
  }
  if (moduleId === 'plan') {
    return [
      { title: '文案', step: 'script', value: shot.script, onChange: (script) => onChange({ script }) },
      {
        title: '分镜',
        step: 'storyboard',
        value: shot.storyboard,
        onChange: (storyboard) => onChange({ storyboard }),
      },
    ]
  }
  if (moduleId === 'assets') {
    const media = mediaFor('frame')
    return [
      {
        title: '关键帧',
        step: 'frame',
        value: shot.frameNote,
        stale: shot.frameStale,
        mediaId: shot.frameMediaId,
        mediaMime: media?.mime,
        onChange: (frameNote) => onChange({ frameNote }),
      },
    ]
  }
  if (moduleId === 'prompt') {
    return [{ title: '提示词', step: null, value: shot.prompt, onChange: (prompt) => onChange({ prompt }) }]
  }
  const video = mediaFor('video')
  const voice = mediaFor('voice')
  return [
    {
      title: '镜头视频',
      step: 'video',
      value: shot.videoNote,
      stale: shot.videoStale,
      mediaId: shot.videoMediaId,
      mediaMime: video?.mime,
      onChange: (videoNote) => onChange({ videoNote }),
    },
    {
      title: '配音',
      step: 'voice',
      value: shot.voiceNote,
      stale: shot.voiceStale,
      mediaId: shot.voiceMediaId,
      mediaMime: voice?.mime,
      onChange: (voiceNote) => onChange({ voiceNote }),
    },
  ]
}

function mediaIdFor(shot: Shot, role: MediaRole) {
  if (role === 'frame') return shot.frameMediaId
  if (role === 'video') return shot.videoMediaId
  return shot.voiceMediaId
}

function mediaRole(mime: string): MediaRole | null {
  if (mime.startsWith('image/')) return 'frame'
  if (mime.startsWith('video/')) return 'video'
  if (mime.startsWith('audio/')) return 'voice'
  return null
}

function MediaView({ id, mime, name }: { id: string; mime: string; name: string }) {
  const [url, setUrl] = useState('')
  useEffect(() => {
    let alive = true
    let objectUrl = ''
    getMedia(id)
      .then((blob) => {
        if (!blob || !alive) return
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
      })
      .catch(() => {
        if (alive) setUrl('')
      })
    return () => {
      alive = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])
  if (!url) return <p className="mt-2 text-xs text-[#A9B4C6]">正在打开 {name}</p>
  if (mime.startsWith('video/')) return <video src={url} controls className="mt-2 max-h-80 w-full rounded-lg" />
  if (mime.startsWith('audio/')) return <audio src={url} controls className="mt-2 w-full" />
  return <img src={url} alt={name} className="mt-2 max-h-80 w-full rounded-lg object-contain" />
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
    <label className="text-xs text-[#A9B4C6]">
      {label}
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="mt-1 w-full rounded-lg border border-[#A9B4C6]/20 bg-[#0B0F16] px-3 py-2 text-sm text-[#F4EFE6] outline-none"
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
      <p className="mt-2 text-sm text-[#A9B4C6]">四类密钥只留在这一页。保存后只显示末四位。</p>
      <div className="mt-6 space-y-4">
        {(Object.keys(capabilityLabel) as Capability[]).map((capability) => (
          <div key={capability} className="rounded-2xl border border-[#A9B4C6]/25 bg-[#151A24] p-4">
            <div className="flex items-center justify-between gap-3">
              <p>{capabilityLabel[capability]}</p>
              <p className="text-sm text-[#A9B4C6]">{mask(keys[capability])}</p>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="password"
                value={drafts[capability]}
                onChange={(event) => onDraft(capability, event.target.value)}
                placeholder="填入密钥"
                className="min-w-0 flex-1 rounded-lg border border-[#A9B4C6]/20 bg-[#0B0F16] px-3 py-2 text-sm outline-none"
              />
              <button
                type="button"
                onClick={() => onSave(capability)}
                className="rounded-full bg-[#E4C48A] px-4 py-2 text-sm text-[#1A140C]"
              >
                保存
              </button>
              <button type="button" onClick={() => onClear(capability)} className="text-sm text-[#A9B4C6]">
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
        <p className="mt-4 text-sm text-[#A9B4C6]">还没有输出。在操作台确认一步之后，会出现在这里。</p>
      ) : (
        <ul className="mt-6 space-y-3">
          {items.map((item) => (
            <li key={item.id} className="rounded-2xl border border-[#A9B4C6]/25 bg-[#151A24] p-4">
              <p className="text-xs tracking-wide text-[#A9B4C6]">
                {item.shotName} · {item.kind}
              </p>
              <p className="mt-2 text-sm leading-relaxed whitespace-pre-wrap">{item.text}</p>
              {item.mediaId ? <MediaView id={item.mediaId} mime={item.mediaMime || ''} name={item.text} /> : null}
              {item.files?.map((file) => (
                <button
                  key={file.name}
                  type="button"
                  onClick={() => downloadFile(file.name, file.content, file.mime)}
                  className="mt-3 mr-3 text-sm text-[#E4C48A]"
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
