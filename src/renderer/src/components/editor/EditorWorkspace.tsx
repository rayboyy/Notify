import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useEditorStore } from '@renderer/stores/editorStore'
import { useTabsStore } from '@renderer/stores/tabsStore'
import { EASE_OUT_EXPO } from '@renderer/lib/motion'
import { EditorTopBar } from './EditorTopBar'
import { TabBar } from './TabBar'
import { SideDrawer } from './SideDrawer'
import { DocumentCanvas } from './DocumentCanvas'
import { FloatingToolbar } from './FloatingToolbar'
import { DocSearchBar } from './DocSearchBar'
import { ExportModal } from './ExportModal'
import { ImportPagesModal } from './ImportPagesModal'
import { AddPagesModal } from './AddPagesModal'

export function EditorWorkspace() {
  const sideDrawerOpen = useEditorStore((s) => s.sideDrawerOpen)
  const minimalTopBar = useEditorStore((s) => s.minimalTopBar)
  const toggleMinimalTopBar = useEditorStore((s) => s.toggleMinimalTopBar)
  const hasMultipleTabs = useTabsStore((s) => s.openTabs.length > 1)
  const [searchOpen, setSearchOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [addPagesOpen, setAddPagesOpen] = useState(false)
  const [importPagesOpen, setImportPagesOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        void window.notifyAPI.export.printWindow()
      } else if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault()
        toggleMinimalTopBar()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleMinimalTopBar])

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)]"
    >
      <AnimatePresence initial={false}>
        {!minimalTopBar && hasMultipleTabs && (
          <motion.div
            key="editor-tabbar"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 36, opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            className="shrink-0 overflow-hidden"
          >
            <TabBar />
          </motion.div>
        )}
      </AnimatePresence>
      <EditorTopBar
        onToggleSearch={() => setSearchOpen((v) => !v)}
        onOpenExport={() => setExportOpen(true)}
        onOpenAddPages={() => setAddPagesOpen(true)}
      />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>
          {sideDrawerOpen && <SideDrawer onOpenImportPages={() => setImportPagesOpen(true)} />}
        </AnimatePresence>
        <div className="relative flex min-w-0 flex-1 overflow-hidden">
          <DocumentCanvas />
          <FloatingToolbar />
          <AnimatePresence>
            {searchOpen && <DocSearchBar onClose={() => setSearchOpen(false)} />}
          </AnimatePresence>
        </div>
      </div>
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <AddPagesModal
        open={addPagesOpen}
        onClose={() => setAddPagesOpen(false)}
        onOpenImportPages={() => setImportPagesOpen(true)}
      />
      <ImportPagesModal open={importPagesOpen} onClose={() => setImportPagesOpen(false)} />
    </motion.div>
  )
}
