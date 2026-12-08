import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { toast, Toaster } from 'sonner'
import { THEME_META } from '@shared/settingsSchema'
import { useSettingsStore } from './stores/settingsStore'
import { useEditorStore } from './stores/editorStore'
import { Titlebar } from './components/chrome/Titlebar'
import { OnboardingModal } from './components/chrome/OnboardingModal'
import { LibraryWorkspace } from './components/library/LibraryWorkspace'
import { EditorWorkspace } from './components/editor/EditorWorkspace'
import { SettingsModal } from './components/settings/SettingsModal'
import { ShortcutsModal } from './components/chrome/ShortcutsModal'

export default function App() {
  const { settings, loaded, load } = useSettingsStore()
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)

  useEffect(() => {
    void load()
  }, [load])

  // In-app update notifications (download & restart directly without reinstalling)
  const notifiedVersionRef = useRef<string | null>(null)
  const downloadedVersionRef = useRef<string | null>(null)
  useEffect(() => {
    const handleUpdate = (u: import('@shared/types').UpdateState) => {
      if (u.status === 'available' && u.availableVersion && notifiedVersionRef.current !== u.availableVersion) {
        notifiedVersionRef.current = u.availableVersion
        toast.info(`Update v${u.availableVersion} available`, {
          id: 'notify-app-update',
          duration: 15000,
          description: 'Download and install directly inside Notify.',
          action: {
            label: 'Download',
            onClick: () => {
              void window.notifyAPI.updater.downloadUpdate()
            }
          }
        })
      } else if (u.status === 'downloading') {
        toast.loading(`Downloading update... ${u.progress}%`, {
          id: 'notify-app-update'
        })
      } else if (
        u.status === 'downloaded' &&
        u.availableVersion &&
        downloadedVersionRef.current !== u.availableVersion
      ) {
        downloadedVersionRef.current = u.availableVersion
        toast.success(`Update v${u.availableVersion} ready`, {
          id: 'notify-app-update',
          duration: Infinity,
          description: 'Restart Notify to apply the update.',
          action: {
            label: 'Restart & Update',
            onClick: () => {
              void window.notifyAPI.updater.installUpdate()
            }
          }
        })
      }
    }

    void window.notifyAPI.updater.getState().then(handleUpdate)
    return window.notifyAPI.updater.onStateChange(handleUpdate)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F11') {
        e.preventDefault()
        void window.notifyAPI.window.toggleFullscreen()
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault()
        setSettingsOpen((v) => !v)
      } else if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault()
        setShortcutsOpen((v) => !v)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const isDark = THEME_META.find((t) => t.id === settings.theme)?.isDark ?? true
  const showOnboarding = loaded && (!settings.onboardingCompleted || !settings.vaultPath)

  return (
    <MotionConfig reducedMotion={settings.reduceAnimations ? 'always' : 'user'}>
      <div className="notify-ambient-bg notify-grain relative flex h-full w-full flex-col overflow-hidden">
        <Titlebar
          onOpenSettings={() => setSettingsOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />

        <div className="relative flex-1 overflow-hidden">
          <AnimatePresence mode="popLayout" initial={false}>
            {!loaded ? null : showOnboarding ? (
              <OnboardingModal key="onboarding" />
            ) : activeDoc ? (
              <EditorWorkspace key="editor-workspace" />
            ) : (
              <LibraryWorkspace key="library-workspace" />
            )}
          </AnimatePresence>
        </div>

        <SettingsModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
        />
        <ShortcutsModal open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} />

        <Toaster
          position="bottom-right"
          theme={isDark ? 'dark' : 'light'}
          offset={20}
          toastOptions={{
            style: {
              background: 'var(--bg-material)',
              border: '1px solid var(--border-strong)',
              color: 'var(--text-primary)',
              boxShadow: 'var(--shadow-float)',
              fontFamily: 'var(--font-sans)',
              fontSize: '13.5px',
              borderRadius: '12px'
            }
          }}
        />
      </div>
    </MotionConfig>
  )
}
