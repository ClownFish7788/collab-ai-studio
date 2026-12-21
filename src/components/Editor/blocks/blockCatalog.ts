export type BlockId =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'bulletList'
  | 'orderedList'
  | 'taskList'
  | 'blockquote'
  | 'codeBlock'
  | 'horizontalRule'

export type IconKey =
  | 'pilcrow'
  | 'heading-1'
  | 'heading-2'
  | 'heading-3'
  | 'list'
  | 'list-ordered'
  | 'list-checks'
  | 'quote'
  | 'code'
  | 'minus'

export interface BlockCatalogItem {
  id: BlockId
  label: string
  keywords: readonly string[]
  markdownHint: string
  icon: IconKey
  inTypeMenu: boolean
}

export const BLOCK_CATALOG: readonly BlockCatalogItem[] = [
  {
    id: 'paragraph',
    label: '正文',
    keywords: ['text', 'paragraph', 'zhengwen', 'zw'],
    markdownHint: '',
    icon: 'pilcrow',
    inTypeMenu: true,
  },
  {
    id: 'heading1',
    label: '标题 1',
    keywords: ['h1', 'heading', 'biaoti', 'bt', 'biaoti1', 'bt1'],
    markdownHint: '#',
    icon: 'heading-1',
    inTypeMenu: true,
  },
  {
    id: 'heading2',
    label: '标题 2',
    keywords: ['h2', 'heading', 'biaoti', 'bt', 'biaoti2', 'bt2'],
    markdownHint: '##',
    icon: 'heading-2',
    inTypeMenu: true,
  },
  {
    id: 'heading3',
    label: '标题 3',
    keywords: ['h3', 'heading', 'biaoti', 'bt', 'biaoti3', 'bt3'],
    markdownHint: '###',
    icon: 'heading-3',
    inTypeMenu: true,
  },
  {
    id: 'bulletList',
    label: '无序列表',
    keywords: ['ul', 'bullet', 'list', 'wuxu', 'wx', 'liebiao', 'lb'],
    markdownHint: '-',
    icon: 'list',
    inTypeMenu: true,
  },
  {
    id: 'orderedList',
    label: '有序列表',
    keywords: ['ol', 'ordered', 'number', 'youxu', 'yx', 'liebiao', 'lb'],
    markdownHint: '1.',
    icon: 'list-ordered',
    inTypeMenu: true,
  },
  {
    id: 'taskList',
    label: '任务清单',
    keywords: ['todo', 'task', 'check', 'renwu', 'rw', 'qingdan', 'qd'],
    markdownHint: '[]',
    icon: 'list-checks',
    inTypeMenu: true,
  },
  {
    id: 'blockquote',
    label: '引用',
    keywords: ['quote', 'blockquote', 'yinyong', 'yy'],
    markdownHint: '>',
    icon: 'quote',
    inTypeMenu: true,
  },
  {
    id: 'codeBlock',
    label: '代码块',
    keywords: ['code', 'codeblock', 'daima', 'dm', 'daimakuai', 'dmk'],
    markdownHint: '```',
    icon: 'code',
    inTypeMenu: true,
  },
  {
    id: 'horizontalRule',
    label: '分割线',
    keywords: ['hr', 'divider', 'line', 'fengexian', 'fgx'],
    markdownHint: '---',
    icon: 'minus',
    inTypeMenu: false,
  },
]

export function filterBlocks(
  items: readonly BlockCatalogItem[],
  query: string,
): BlockCatalogItem[] {
  const q = query.trim().toLowerCase()
  if (q === '') {
    return [...items]
  }

  const matched: Array<{ item: BlockCatalogItem; rank: number; index: number }> = []

  items.forEach((item, index) => {
    const lowerLabel = item.label.toLowerCase()
    if (lowerLabel.startsWith(q)) {
      matched.push({ item, rank: 0, index })
      return
    }
    if (item.keywords.some((kw) => kw.toLowerCase().startsWith(q))) {
      matched.push({ item, rank: 1, index })
      return
    }
    if (lowerLabel.includes(q)) {
      matched.push({ item, rank: 2, index })
    }
  })

  matched.sort((a, b) => a.rank - b.rank || a.index - b.index)
  return matched.map((entry) => entry.item)
}
