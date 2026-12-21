'use client'

import {
  Code,
  Heading1,
  Heading2,
  Heading3,
  List,
  ListChecks,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  type LucideIcon,
} from 'lucide-react'
import type { IconKey } from './blockCatalog'

const ICON_MAP: Record<IconKey, LucideIcon> = {
  pilcrow: Pilcrow,
  'heading-1': Heading1,
  'heading-2': Heading2,
  'heading-3': Heading3,
  list: List,
  'list-ordered': ListOrdered,
  'list-checks': ListChecks,
  quote: Quote,
  code: Code,
  minus: Minus,
}

export default function BlockIcon({
  icon,
  size = 16,
}: {
  icon: IconKey
  size?: number
}) {
  const Icon = ICON_MAP[icon]
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />
}
