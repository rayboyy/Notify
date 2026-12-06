import { useEffect, useState } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { Toaster } from 'sonner'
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
              <EditorWorkspace key={`editor-${activeDoc.entry.id}`} />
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
              background: 'var(--bg-glass)',
              border: '1px solid var(--border-subtle)',
              color: 'var(--text-primary)',
              backdropFilter: 'blur(20px) saturate(160%)',
              boxShadow: 'var(--shadow-float)',
              fontFamily: 'var(--font-sans)',
              fontSize: '13px',
              borderRadius: '12px'
            }
          }}
        />
      </div>
    </MotionConfig>
  )
}
