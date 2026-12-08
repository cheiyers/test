export type Step = 'script' | 'storyboard' | 'frame' | 'video' | 'voice'
export type TaskStatus = '排队' | '运行' | '成功' | '失败' | '取消' | '过期'

export type Task = {
  id: string
  shotId: string
  step: Step
  key: string
  externalId: string
  status: TaskStatus
  result: string
}

export function taskKey(shotId: string, step: Step, input: string) {
  return `${shotId}:${step}:${input}`
}

export function claimTask(tasks: Task[], draft: Omit<Task, 'id' | 'externalId' | 'status'>): {
  tasks: Task[]
  task: Task
  created: boolean
} {
  const existing = tasks.find(
    (task) => task.key === draft.key && (task.status === '排队' || task.status === '运行' || task.status === '成功'),
  )
  if (existing) return { tasks, task: existing, created: false }
  const task: Task = {
    ...draft,
    id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    externalId: `ext-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    status: '运行',
  }
  return { tasks: [task, ...tasks], task, created: true }
}

export function resumeRunning(tasks: Task[]) {
  const resumed: Task[] = []
  const next = tasks.map((task) => {
    if ((task.status === '排队' || task.status === '运行') && task.externalId) {
      const done: Task = { ...task, status: '成功' }
      resumed.push(done)
      return done
    }
    return task
  })
  return { tasks: next, resumed }
}
