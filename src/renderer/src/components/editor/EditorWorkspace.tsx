import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { useEditorStore } from '@renderer/stores/editorStore'
import { TRANSITION_VIEW } from '@renderer/lib/motion'
import { EditorTopBar } from './EditorTopBar'
import { TabBar } from './TabBar'
import { SideDrawer } from './SideDrawer'
import { DocumentCanvas } from './DocumentCanvas'
import { FloatingToolbar } from './FloatingToolbar'
import { DocSearchBar } from './DocSearchBar'
import { ExportModal } from './ExportModal'

export function EditorWorkspace() {
  const { sideDrawerOpen } = useEditorStore()
  const [searchOpen, setSearchOpen] = useState(false)
  const [exportOpen, setExportOpen] = useState(false)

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
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={TRANSITION_VIEW}
      className="flex h-full w-full flex-col overflow-hidden"
    >
      <TabBar />
      <EditorTopBar
        onToggleSearch={() => setSearchOpen((v) => !v)}
        onOpenExport={() => setExportOpen(true)}
      />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>{sideDrawerOpen && <SideDrawer />}</AnimatePresence>
        <DocumentCanvas />
        <FloatingToolbar />
        <AnimatePresence>
          {searchOpen && <DocSearchBar onClose={() => setSearchOpen(false)} />}
        </AnimatePresence>
      </div>
      <ExportModal open={exportOpen} onClose={() => setExportOpen(false)} />
    </motion.div>
  )
}
