import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useEditorStore } from '@renderer/stores/editorStore'
import { EditorTopBar } from './EditorTopBar'
import { TabBar } from './TabBar'
import { SideDrawer } from './SideDrawer'
import { DocumentCanvas } from './DocumentCanvas'
import { FloatingToolbar } from './FloatingToolbar'
import { DocSearchBar } from './DocSearchBar'
import { ExportModal } from './ExportModal'
import { ImportPagesModal } from './ImportPagesModal'

export function EditorWorkspace() {
  const { sideDrawerOpen } = useEditorStore()
  const [searchOpen, setSearchOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)
  const [importPagesOpen, setImportPagesOpen] = useState(false)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setSearchOpen((v) => !v)
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault()
        void window.notifyAPI.export.printWindow()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.992 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.992 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className="absolute inset-0 flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)] will-change-transform"
    >
      <TabBar />
      <EditorTopBar
        onToggleSearch={() => setSearchOpen((v) => !v)}
        onOpenExport={() => setExportOpen(true)}
        onOpenImportPages={() => setImportPagesOpen(true)}
      />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>
          {sideDrawerOpen && <SideDrawer onOpenImportPages={() => setImportPagesOpen(true)} />}
        </AnimatePresence>
        <DocumentCanvas />
        <FloatingToolbar />
        <AnimatePresence>
          {searchOpen && <DocSearchBar onClose={() => setSearchOpen(false)} />}
        </AnimatePresence>
      </div>
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
      <ImportPagesModal open={importPagesOpen} onClose={() => setImportPagesOpen(false)} />
    </motion.div>
  )
}
