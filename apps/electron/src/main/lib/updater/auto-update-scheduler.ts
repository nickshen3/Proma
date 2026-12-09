/**
 * 自动更新调度器
 *
 * 把「是否自动更新」设置翻译成定时器行为：
 * - 开启：启动延迟首次检查 + 周期复查
 * - 关闭：不安排任何自动检查，仅保留渲染进程手动触发
 *
 * 定时器全部通过构造参数注入，便于单测。
 */

export interface AutoUpdateSchedulerOptions {
  /** 执行一次更新检查 */
  check: () => void
  /** 初始是否启用自动更新，默认 true */
  enabled?: boolean
  /** 启动延迟首次检查的等待时间，默认 10 秒 */
  startupDelayMs?: number
  /** 周期检查间隔，默认 4 小时 */
  intervalMs?: number
  /** 注入时钟以便测试 */
  setTimeoutFn?: (callback: () => void, ms: number) => ReturnType<typeof setTimeout>
  /** 注入时钟以便测试 */
  clearTimeoutFn?: (timer: ReturnType<typeof setTimeout>) => void
  /** 注入时钟以便测试 */
  setIntervalFn?: (callback: () => void, ms: number) => ReturnType<typeof setInterval>
  /** 注入时钟以便测试 */
  clearIntervalFn?: (timer: ReturnType<typeof setInterval>) => void
}

export interface AutoUpdateScheduler {
  /** 应用启动时调用一次：按当前开关安排自动检查。 */
  start(): void
  /** 设置变更入口：关闭时取消未触发的自动检查；开启时恢复周期检查。 */
  setEnabled(enabled: boolean): void
  /** 释放全部定时器；释放后 setEnabled 不再重建定时器。 */
  dispose(): void
}

export function createAutoUpdateScheduler({
  check,
  enabled = true,
  startupDelayMs = 10_000,
  intervalMs = 4 * 60 * 60 * 1000,
  setTimeoutFn = setTimeout,
  clearTimeoutFn = clearTimeout,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
}: AutoUpdateSchedulerOptions): AutoUpdateScheduler {
  let currentEnabled = enabled
  let disposed = false
  let started = false
  let startupTimer: ReturnType<typeof setTimeout> | null = null
  let intervalTimer: ReturnType<typeof setInterval> | null = null

  const clearStartupTimer = (): void => {
    if (!startupTimer) return
    clearTimeoutFn(startupTimer)
    startupTimer = null
  }

  const clearIntervalTimer = (): void => {
    if (!intervalTimer) return
    clearIntervalFn(intervalTimer)
    intervalTimer = null
  }

  /** 启动周期检查；已启动或已释放时是幂等操作 */
  const startInterval = (): void => {
    if (disposed || intervalTimer) return
    // 包一层状态守卫：取消定时器后已进入事件队列的回调也不再触发检查。
    intervalTimer = setIntervalFn(() => {
      if (disposed || !currentEnabled) return
      check()
    }, intervalMs)
  }

  return {
    start() {
      if (disposed || started) return
      started = true
      if (!currentEnabled) {
        console.log('[更新] 自动更新已关闭，跳过启动自动检查')
        return
      }
      startupTimer = setTimeoutFn(() => {
        startupTimer = null
        // 关闭/释放后已进入事件队列的回调也不再触发检查。
        if (disposed || !currentEnabled) return
        console.log('[更新] 首次自动检查更新')
        check()
      }, startupDelayMs)
      startInterval()
    },

    setEnabled(next) {
      currentEnabled = next
      if (!next) {
        console.log('[更新] 自动更新已关闭，取消自动检查')
        clearStartupTimer()
        clearIntervalTimer()
        return
      }
      // 重新开启：恢复周期检查；不补跑启动延迟检查，避免切换设置立即发起网络请求。
      startInterval()
    },

    dispose() {
      disposed = true
      clearStartupTimer()
      clearIntervalTimer()
    },
  }
}
