import { describe, expect, test } from 'bun:test'
import { createAutoUpdateScheduler } from './auto-update-scheduler'

describe('自动更新调度器', () => {
  test('Given 自动更新开启 When 启动 Then 安排启动延迟检查与周期检查', () => {
    let startupCallback: (() => void) | undefined
    let intervalCallback: (() => void) | undefined
    let startupDelayMs = 0
    let intervalMs = 0
    let checkCount = 0

    const scheduler = createAutoUpdateScheduler({
      check: () => { checkCount += 1 },
      setTimeoutFn: (callback, ms) => {
        startupCallback = callback
        startupDelayMs = ms
        return 1 as unknown as ReturnType<typeof setTimeout>
      },
      setIntervalFn: (callback, ms) => {
        intervalCallback = callback
        intervalMs = ms
        return 2 as unknown as ReturnType<typeof setInterval>
      },
    })

    scheduler.start()

    expect(startupCallback).toBeDefined()
    expect(intervalCallback).toBeDefined()
    expect(startupDelayMs).toBe(10_000)
    expect(intervalMs).toBe(4 * 60 * 60 * 1000)

    startupCallback?.()
    intervalCallback?.()
    expect(checkCount).toBe(2)
  })

  test('Given 自动更新关闭 When 启动 Then 不安排任何检查', () => {
    let scheduled = false

    const scheduler = createAutoUpdateScheduler({
      check: () => {},
      enabled: false,
      setTimeoutFn: () => {
        scheduled = true
        return 1 as unknown as ReturnType<typeof setTimeout>
      },
      setIntervalFn: () => {
        scheduled = true
        return 2 as unknown as ReturnType<typeof setInterval>
      },
    })

    scheduler.start()

    expect(scheduled).toBe(false)
  })

  test('Given 自动更新运行中 When 关闭 Then 取消未触发的启动检查与周期检查', () => {
    let startupCanceled = false
    let intervalCanceled = false
    let startupCallback: (() => void) | undefined
    let checkCount = 0

    const scheduler = createAutoUpdateScheduler({
      check: () => { checkCount += 1 },
      setTimeoutFn: (callback) => {
        startupCallback = callback
        return 1 as unknown as ReturnType<typeof setTimeout>
      },
      clearTimeoutFn: () => { startupCanceled = true },
      setIntervalFn: () => 2 as unknown as ReturnType<typeof setInterval>,
      clearIntervalFn: () => { intervalCanceled = true },
    })

    scheduler.start()
    scheduler.setEnabled(false)

    expect(startupCanceled).toBe(true)
    expect(intervalCanceled).toBe(true)

    // 已清除的启动回调即使被调用，也不应再触发检查（真实定时器不会触发，这里验证幂等性）
    startupCallback?.()
    expect(checkCount).toBe(0)
  })

  test('Given 自动更新关闭后 When 重新开启 Then 恢复周期检查但不补跑启动延迟检查', () => {
    let intervalCallback: (() => void) | undefined
    let startupCount = 0
    let checkCount = 0

    const scheduler = createAutoUpdateScheduler({
      check: () => { checkCount += 1 },
      enabled: false,
      setTimeoutFn: () => {
        startupCount += 1
        return 1 as unknown as ReturnType<typeof setTimeout>
      },
      setIntervalFn: (callback) => {
        intervalCallback = callback
        return 2 as unknown as ReturnType<typeof setInterval>
      },
    })

    scheduler.start()
    expect(startupCount).toBe(0)

    scheduler.setEnabled(true)
    expect(intervalCallback).toBeDefined()
    expect(startupCount).toBe(0)

    intervalCallback?.()
    expect(checkCount).toBe(1)
  })

  test('Given 调度器已释放 When 切换开关 Then 不再重建定时器', () => {
    let intervalCount = 0

    const scheduler = createAutoUpdateScheduler({
      check: () => {},
      setIntervalFn: () => {
        intervalCount += 1
        return 1 as unknown as ReturnType<typeof setInterval>
      },
    })

    scheduler.start()
    expect(intervalCount).toBe(1)

    scheduler.dispose()
    scheduler.setEnabled(true)
    expect(intervalCount).toBe(1)
  })
})
