import {
  Atom,
  BookOpen,
  Calculator,
  Code2,
  Cpu,
  Dna,
  FlaskConical,
  Globe,
  Music,
  Sigma,
  Sparkles,
  Star,
  type LucideIcon
} from 'lucide-react'

export const FOLDER_ICON_OPTIONS: Array<{ id: string; label: string; Icon: LucideIcon }> = [
  { id: 'atom', label: 'Physics', Icon: Atom },
  { id: 'flask', label: 'Chemistry', Icon: FlaskConical },
  { id: 'sigma', label: 'Maths', Icon: Sigma },
  { id: 'book', label: 'Literature', Icon: BookOpen },
  { id: 'dna', label: 'Biology', Icon: Dna },
  { id: 'calculator', label: 'Problems', Icon: Calculator },
  { id: 'code', label: 'Code', Icon: Code2 },
  { id: 'cpu', label: 'Tech', Icon: Cpu },
  { id: 'globe', label: 'Geography', Icon: Globe },
  { id: 'music', label: 'Music', Icon: Music },
  { id: 'star', label: 'Important', Icon: Star },
  { id: 'sparkles', label: 'Ideas', Icon: Sparkles }
]

export function getFolderIcon(iconId: string | null | undefined): LucideIcon | null {
  if (!iconId) return null
  return FOLDER_ICON_OPTIONS.find((o) => o.id === iconId)?.Icon ?? null
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const day = String(d.getDate()).padStart(2, '0')
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const year = d.getFullYear()
  return `${day}-${month}-${year}`
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function darkenHex(hex: string, amount = 0.22): string {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return '#3b4a8a'
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)))
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)))
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)))
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`
}
