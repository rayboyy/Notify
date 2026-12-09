import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { toast, Toaster } from 'sonner'
import { THEME_META } from '@shared/settingsSchema'
import { useSettingsStore } from './stores/settingsStore'
import { useEditorStore } from './stores/editorStore'
import { useLibraryStore } from './stores/libraryStore'
import { useAnnotationStore } from './stores/annotationStore'
import { Titlebar } from './components/chrome/Titlebar'
import { OnboardingModal } from './components/chrome/OnboardingModal'
import { LibraryWorkspace } from './components/library/LibraryWorkspace'
import { EditorWorkspace } from './components/editor/EditorWorkspace'
import { SettingsModal } from './components/settings/SettingsModal'
import { ShortcutsModal } from './components/chrome/ShortcutsModal'
import { CommandPalette } from './components/chrome/CommandPalette'

export default function App() {
  const { settings, loaded, load } = useSettingsStore()
  const activeDoc = useEditorStore((s) => s.activeDoc)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [shortcutsOpen, setShortcutsOpen] = useState(false)

  useEffect(() => {
    void load()
  }, [load])

  // Flush any pending unsaved annotations before Electron closes the window
  useEffect(() => {
    return window.notifyAPI.window.onBeforeClose(() => {
      void useAnnotationStore
        .getState()
        .flushAllDirty()
        .catch(() => {})
        .finally(() => {
          window.notifyAPI.window.confirmClose()
        })
    })
  }, [])

  // In-app update notifications (only shown when Settings modal is closed — never duplicates loaders!)
  const notifiedVersionRef = useRef<string | null>(null)
  const downloadedVersionRef = useRef<string | null>(null)
  const settingsOpenRef = useRef(settingsOpen)
  settingsOpenRef.current = settingsOpen

  useEffect(() => {
    if (settingsOpen) {
      toast.dismiss('notify-app-update')
    }
  }, [settingsOpen])

  useEffect(() => {
    const handleUpdate = (u: import('@shared/types').UpdateState) => {
      // Settings modal renders its own inline studio updater card — never show a second toast loader!
      if (settingsOpenRef.current) {
        toast.dismiss('notify-app-update')
        return
      }

      if (u.status === 'available' && u.availableVersion && notifiedVersionRef.current !== u.availableVersion) {
        notifiedVersionRef.current = u.availableVersion
        toast.info(`Notify v${u.availableVersion} available`, {
          id: 'notify-app-update',
          duration: 12000,
          description: 'Updates silently inside Notify — no installer wizard.',
          action: {
            label: 'Download',
            onClick: () => {
              void window.notifyAPI.updater.downloadUpdate()
            }
          }
        })
      } else if (u.status === 'downloading') {
        toast.loading(`Downloading Notify v${u.availableVersion ?? ''} · ${u.progress}%`, {
          id: 'notify-app-update',
          description: 'Installing silently in the background once ready.'
        })
      } else if (
        u.status === 'downloaded' &&
        u.availableVersion &&
        downloadedVersionRef.current !== u.availableVersion
      ) {
        downloadedVersionRef.current = u.availableVersion
        toast.success(`Notify v${u.availableVersion} ready`, {
          id: 'notify-app-update',
          duration: Infinity,
          description: 'Restart to apply instantly — your notes stay untouched.',
          action: {
            label: 'Restart & Apply',
            onClick: () => {
              void useAnnotationStore
                .getState()
                .flushAllDirty()
                .finally(() => {
                  void window.notifyAPI.updater.installUpdate()
                })
            }
          }
        })
      } else if (u.status === 'not-available' || u.status === 'error') {
        toast.dismiss('notify-app-update')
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
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        const lib = useLibraryStore.getState()
        lib.setCommandPaletteOpen(!lib.commandPaletteOpen)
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

        {activeDoc && !showOnboarding && (
          <CommandPalette
            onNewFolder={() => {
              void useEditorStore.getState().closeDocument()
            }}
            onNewNotebook={() => {
              void useEditorStore.getState().closeDocument()
            }}
            onImportPdfs={() => {
              void useEditorStore.getState().closeDocument()
            }}
            onOpenNotebook={(id) => {
              const found = useLibraryStore.getState().allNotebooks.find((n) => n.id === id)
              if (found) void useEditorStore.getState().openDocument(found)
            }}
          />
        )}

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
