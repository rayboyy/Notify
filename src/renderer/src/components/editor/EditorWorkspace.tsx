import { AnimatePresence, motion } from 'motion/react'
import { useEditorStore } from '@renderer/stores/editorStore'
import { TRANSITION_VIEW } from '@renderer/lib/motion'
import { EditorTopBar } from './EditorTopBar'
import { SideDrawer } from './SideDrawer'
import { DocumentCanvas } from './DocumentCanvas'
import { FloatingToolbar } from './FloatingToolbar'

export function EditorWorkspace() {
  const { sideDrawerOpen } = useEditorStore()

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.985 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.985 }}
      transition={TRANSITION_VIEW}
      className="flex h-full w-full flex-col overflow-hidden"
    >
      <EditorTopBar />
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <AnimatePresence initial={false}>{sideDrawerOpen && <SideDrawer />}</AnimatePresence>
        <DocumentCanvas />
        <FloatingToolbar />
      </div>
    </motion.div>
  )
}
