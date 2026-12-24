import React, { useCallback, useEffect, useRef, useState } from 'react'

interface DemoViewportProps {
  children: React.ReactNode
  /** Base non-fullscreen height & background classes (e.g. "h-[460px] bg-[#050b16] sm:h-[510px]") */
  className?: string
  /** Optional title shown in the top-left pill while in fullscreen mode */
  fullscreenTitle?: string
  /** Optional interactive controls rendered at the top-left while in fullscreen mode */
  fullscreenToolbar?: React.ReactNode
  /** Optional position of the fullscreen button (defaults to top-right) */
  buttonPosition?: 'top-right' | 'top-left'
}

export default function DemoViewport({
  children,
  className = 'h-[400px] bg-[#08101e] sm:h-[440px]',
  fullscreenTitle,
  fullscreenToolbar,
  buttonPosition = 'top-right',
}: DemoViewportProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [isNativeFs, setIsNativeFs] = useState(false)

  // Keep native browser fullscreen state synced (when user clicks optional "系统全屏" or presses Esc)
  useEffect(() => {
    const handleFsChange = () => {
      setIsNativeFs(document.fullscreenElement === containerRef.current)
      window.dispatchEvent(new Event('resize'))
    }
    document.addEventListener('fullscreenchange', handleFsChange)
    return () => document.removeEventListener('fullscreenchange', handleFsChange)
  }, [])

  // Toggle Starlight chrome visibility, body scroll lock, ESC shortcut, and R3F Canvas resize
  useEffect(() => {
    const root = document.documentElement
    if (!isFullscreen) {
      root.classList.remove('demo-fullscreen-active')
      window.dispatchEvent(new Event('resize'))
      return
    }

    root.classList.add('demo-fullscreen-active')
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false)
        if (document.fullscreenElement === containerRef.current) {
          document.exitFullscreen?.().catch(() => {})
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)

    // Ensure R3F ResizeObserver recalculates exact 100vw x 100vh dimensions immediately
    const raf = window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event('resize'))
    })

    return () => {
      window.cancelAnimationFrame(raf)
      root.classList.remove('demo-fullscreen-active')
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
      window.dispatchEvent(new Event('resize'))
    }
  }, [isFullscreen])

  const toggleFullscreen = useCallback(() => {
    setIsFullscreen((prev) => {
      const next = !prev
      if (!next && document.fullscreenElement === containerRef.current) {
        document.exitFullscreen?.().catch(() => {})
      }
      return next
    })
  }, [])

  const toggleNativeOsFullscreen = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    if (document.fullscreenElement === el) {
      document.exitFullscreen?.().catch(() => {})
      return
    }
    if (document.fullscreenEnabled && typeof el.requestFullscreen === 'function') {
      try {
        const res = el.requestFullscreen()
        if (res && typeof res.catch === 'function') {
          res.catch(() => {})
        }
      } catch {
        // Ignore if environment forbids native OS fullscreen
      }
    }
  }, [])

  const btnPosClass = buttonPosition === 'top-left' ? 'left-3 top-3' : 'right-3 top-3'

  return (
    <div
      ref={containerRef}
      data-demo-viewport="true"
      data-fullscreen={isFullscreen ? 'true' : 'false'}
      className={
        isFullscreen
          ? 'fixed inset-0 z-[99999] flex h-screen w-screen flex-col overflow-hidden bg-[#050b16]'
          : `relative w-full overflow-hidden ${className}`
      }
    >
      {/* Fullscreen Top Floating Bar (title + custom interactive controls when expanded) */}
      {isFullscreen && (fullscreenTitle || fullscreenToolbar) && (
        <div className="pointer-events-auto absolute inset-x-3 top-3 z-30 flex flex-wrap items-center justify-between gap-2 pr-44">
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/88 px-3 py-1.5 shadow-xl backdrop-blur-md">
            {fullscreenTitle && (
              <span className="text-xs font-bold tracking-wide text-teal-300">{fullscreenTitle}</span>
            )}
            {fullscreenToolbar}
          </div>
        </div>
      )}

      {/* Fullscreen Controls (Top-Right) */}
      <div className={`absolute z-40 flex items-center gap-1.5 ${btnPosClass}`}>
        {isFullscreen && typeof document !== 'undefined' && document.fullscreenEnabled && (
          <button
            type="button"
            onClick={toggleNativeOsFullscreen}
            title={isNativeFs ? '退出浏览器原生全屏' : '进入浏览器原生全屏'}
            className="hidden cursor-pointer items-center gap-1 rounded-lg border border-slate-600/70 bg-slate-950/82 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 shadow-lg backdrop-blur-md transition-all hover:border-sky-400 hover:text-sky-300 sm:inline-flex"
          >
            <span>{isNativeFs ? '窗口化' : '系统全屏'}</span>
          </button>
        )}
        <button
          type="button"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? '退出全屏' : '全屏演示'}
          title={isFullscreen ? '退出全屏 (Esc)' : '全屏演示'}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-600/70 bg-slate-950/85 px-2.5 py-1.5 text-[11px] font-medium text-slate-100 shadow-lg backdrop-blur-md transition-all hover:border-teal-400 hover:bg-slate-900 hover:text-teal-300"
        >
          {isFullscreen ? (
            <>
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M9 9L4 4m0 0v5m0-5h5M15 9l5-5m0 0v5m0-5h-5M9 15l-5 5m0 0v-5m0 5h5M15 15l5 5m0 0v-5m0 5h-5" />
              </svg>
              <span>退出全屏</span>
            </>
          ) : (
            <>
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
              </svg>
              <span>全屏演示</span>
            </>
          )}
        </button>
      </div>

      {/* Canvas & In-Viewport Overlays */}
      <div className="relative h-full w-full flex-1">{children}</div>
    </div>
  )
}
