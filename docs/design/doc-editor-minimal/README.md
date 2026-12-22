# 文档编辑页极简化 —— 实施规格

> 状态：已定稿，待实施 · 版本 1.0 · 2026-12-21
> 读者：执行实施的 AI / 开发者。先读完第 0 节再动手。

---

## 0. 执行须知（必读）

### 0.1 阅读顺序
1. 本文件第 0–4 节（规则、范围、架构、契约）。
2. 仓库根目录的 [AGENTS.md](../../../AGENTS.md) 和 [AGENT.md](../../../AGENT.md)（协作层的约束）。
3. 现有代码：`src/components/Editor/TiptapEditor.tsx`、`src/components/FontBar/FontBar.tsx`、`src/components/Editor/Editor.module.scss`、`src/app/globals.scss`。
4. 按第 6 节的任务**按顺序**执行，每个任务都是一次独立提交。

### 0.2 硬性规则
- **只改范围内文件**（见 1.2）。看到无关问题只记录在第 9 节“遗留问题”，不要顺手修改。
- **不碰协作层**：`Collaboration` 的 `document` / `field: 'tiptap-content'` 配置、`CustomCursor.ts` 逻辑、`OnlineTiptapEditor.tsx`、`Editor.tsx`、各类 provider 和存储代码都只能原样搬运，不能改行为。
- **每个任务完成时必须通过质量门禁**（见 7.1），否则不得提交。
- 提交信息沿用仓库风格：`type(scope): 中文描述`，scope 用 `editor`。**不 merge、不 push**。
- 每次提交前执行 `git status` 和 `git diff --staged --stat`，确认暂存文件只有本任务的文件。
- 遇到与本规格冲突或规格没覆盖的情况：停下，在第 10 节“决策记录”中追加问题并报告，不要自行猜测。

### 0.3 已确认的决策
| 问题 | 决定 |
|---|---|
| 风格 | 极简（Notion / AFFiNE 风），工具在需要时才出现 |
| 新依赖 | 允许安装 `@tiptap/suggestion`，在仓库根目录安装 |
| 标题下方元信息行（最后编辑 · N 人在线） | 暂不做 |
| 块拖拽手柄 | 暂不做（列入路线图） |
| 深色主题 | 必须支持 |
| 移动端 | 布局需自适应（375px 可用），不做专门的触屏交互 |

---

## 1. 目标与范围

### 1.1 目标
1. **视觉**：去掉边框和卡片感，正文居中成为“一页纸”，排版层级清晰，浅色和深色主题都适配。
2. **操作**：选中文字时出现浮动工具条；输入 `/` 打开块命令菜单；支持 Markdown 快捷输入；标题可以换行，并能用键盘在标题和正文之间切换。
3. **工程**：块类型和样式按钮都由**单一目录（catalog）驱动**；纯逻辑和 UI 分离，可以单元测试；新增块类型只需改两三个固定位置。

### 1.2 范围
| 可修改 | 可新增 | 禁止修改 |
|---|---|---|
| `src/components/Editor/TiptapEditor.tsx` | `src/components/Editor/**` 下的新文件（见 3.1） | `Editor.tsx`、`OnlineTiptapEditor.tsx`、`EditorLoading.*` |
| `src/components/Editor/Editor.module.scss` | `tests/editor/**` | `src/utils/collaboration/**`、`src/hooks/**` |
| `src/components/FontBar/FontBar.tsx` / `.module.scss` | `docs/design/doc-editor-minimal/evidence/**` | 侧边栏、顶栏、`LocalEditor`、白板（tldraw）相关文件 |
| `src/components/Editor/extensions/CustomCursor/CustomCursor.css`（仅样式） | | `globals.scss` 中已有的变量值和规则 |
| `src/app/globals.scss`（**只新增**变量） | | |
| `package.json` / `package-lock.json`（依赖和 `test:editor` 脚本） | | |

### 1.3 非目标
标题元信息行、块拖拽、表格、图片、评论、目录大纲、外层卡片容器样式、viewer 角色的标题只读（见第 9 节）。

---

## 2. 目标效果

| 浅色 · 浮动工具条 | 浅色 · `/` 命令菜单 | 深色 |
|---|---|---|
| ![](mockups/light-bubble-menu.jpg) | ![](mockups/light-slash-menu.jpg) | ![](mockups/dark.jpg) |

> 图片是 AI 生成的示意，用来对齐风格，不是像素级设计稿；数值一律以第 5 节为准。图中的侧边栏、顶栏、标题下方的元信息行、“已同步”标签、块手柄都**不在**本次范围内。深色图中的工具条应为深色（`--card-bg`）。

---

## 3. 架构

### 3.1 目录结构（完成后）
```
src/components/Editor/
├─ TiptapEditor.tsx              # 组装：标题 + 正文 + 菜单（尽量薄）
├─ Editor.module.scss            # 页面布局 + 引入正文排版
├─ styles/_prose.scss            # ProseMirror 内容排版（唯一定义处）
├─ DocTitle/
│  ├─ DocTitle.tsx               # 自动增高 textarea，处理键盘意图
│  └─ DocTitle.module.scss
├─ blocks/
│  ├─ blockCatalog.ts            # 纯数据 + filterBlocks()   【纯逻辑，可测】
│  ├─ blockActions.ts            # BlockId → Tiptap 命令（Record，编译期保证完整）
│  └─ BlockIcon.tsx              # IconKey → lucide 图标
├─ marks/
│  ├─ markCatalog.ts             # 纯数据 + formatShortcut()  【纯逻辑，可测】
│  └─ markActions.ts             # MarkId → Tiptap 命令
├─ logic/
│  ├─ titleKeyboard.ts           # 标题/正文焦点切换的判定      【纯逻辑，可测】
│  ├─ listNavigation.ts          # 菜单高亮项上下循环            【纯逻辑，可测】
│  └─ link.ts                    # 链接规范化与安全校验          【纯逻辑，可测】
└─ extensions/
   ├─ createEditorExtensions.ts  # 唯一的扩展装配入口
   ├─ TitleBridge.ts             # 正文顶部 ↑ / Backspace → 回到标题
   ├─ CustomCursor/              # 现有，不改逻辑
   └─ SlashCommand/
      ├─ SlashCommand.ts         # 基于 @tiptap/suggestion
      ├─ SlashMenu.tsx           # 菜单 UI（纯展示 + 键盘）
      └─ SlashMenu.module.scss
src/components/FontBar/
├─ FontBar.tsx                   # 改造为 BubbleMenu 浮动工具条（保留组件名）
├─ LinkEditor.tsx                # 工具条内的链接输入态
└─ FontBar.module.scss
tests/editor/
├─ blockCatalog.test.mjs
├─ markCatalog.test.mjs
├─ titleKeyboard.test.mjs
├─ listNavigation.test.mjs
└─ link.test.mjs
```

### 3.2 依赖关系
```mermaid
flowchart TD
  TE["TiptapEditor.tsx"] --> DT["DocTitle"]
  TE --> CEE["createEditorExtensions"]
  TE --> FB["FontBar (BubbleMenu)"]
  CEE --> SC["SlashCommand"]
  CEE --> TB["TitleBridge"]
  CEE --> CC["CustomCursor (unchanged)"]
  SC --> SM["SlashMenu"]
  SM --> BC["blockCatalog (pure)"]
  SM --> BA["blockActions"]
  FB --> BC
  FB --> BA
  FB --> MC["markCatalog (pure)"]
  FB --> MA["markActions"]
  FB --> LE["LinkEditor"] --> LK["logic/link (pure)"]
  DT --> TK["logic/titleKeyboard (pure)"]
  TB --> TK
  SM --> LN["logic/listNavigation (pure)"]
```

### 3.3 分层规则（可维护性的核心）
1. **纯逻辑模块**（标注【纯逻辑】的文件）**只允许 `import type`**，不能有任何运行时 import，也不能用 `@/` 别名、`enum`、`namespace`、参数属性。这样 Node 24 可以直接剥离类型运行测试（已验证可行）。
2. **Catalog 是唯一数据源**：命令菜单、工具条下拉、快捷键提示全部从 catalog 读取，UI 组件里不允许再写块类型和中文标签。
3. **Actions 用 `Record<Id, …>` 类型**：catalog 新增 id 而 actions 没有对应实现时，`tsc` 会直接报错。
4. **扩展只在 `createEditorExtensions` 中装配**，`TiptapEditor.tsx` 不直接 import 任何 Tiptap 扩展。
5. **样式只用 CSS 变量**，scss 中不允许出现十六进制颜色（`globals.scss` 定义变量处除外）。

---

## 4. 模块契约

以下签名是约定，实现时可以加私有辅助函数，但**导出的名称、类型和行为必须一致**（测试会依赖它们）。

### 4.1 `blocks/blockCatalog.ts`【纯逻辑】
```ts
export type BlockId =
  | 'paragraph' | 'heading1' | 'heading2' | 'heading3'
  | 'bulletList' | 'orderedList' | 'taskList'
  | 'blockquote' | 'codeBlock' | 'horizontalRule'

export type IconKey =
  | 'pilcrow' | 'heading-1' | 'heading-2' | 'heading-3'
  | 'list' | 'list-ordered' | 'list-checks'
  | 'quote' | 'code' | 'minus'

export interface BlockCatalogItem {
  id: BlockId
  label: string               // 中文显示名
  keywords: readonly string[] // 小写：英文名、拼音全拼、拼音首字母
  markdownHint: string        // 菜单右侧灰字，如 '##'
  icon: IconKey
  inTypeMenu: boolean         // 是否出现在工具条“文本类型”下拉（分割线为 false）
}

export const BLOCK_CATALOG: readonly BlockCatalogItem[]
export function filterBlocks(items: readonly BlockCatalogItem[], query: string): BlockCatalogItem[]
```

`BLOCK_CATALOG` 的内容（顺序即显示顺序）：

| id | label | markdownHint | icon | keywords（示例，至少包含） | inTypeMenu |
|---|---|---|---|---|---|
| paragraph | 正文 | — | pilcrow | text, paragraph, zhengwen, zw | ✓ |
| heading1 | 标题 1 | `#` | heading-1 | h1, heading, biaoti, bt | ✓ |
| heading2 | 标题 2 | `##` | heading-2 | h2, heading, biaoti, bt | ✓ |
| heading3 | 标题 3 | `###` | heading-3 | h3, heading, biaoti, bt | ✓ |
| bulletList | 无序列表 | `-` | list | ul, bullet, list, wuxu, wx, liebiao | ✓ |
| orderedList | 有序列表 | `1.` | list-ordered | ol, ordered, number, youxu, yx, liebiao | ✓ |
| taskList | 任务清单 | `[]` | list-checks | todo, task, check, renwu, rw | ✓ |
| blockquote | 引用 | `>` | quote | quote, yinyong, yy | ✓ |
| codeBlock | 代码块 | ```` ``` ```` | code | code, daima, dm | ✓ |
| horizontalRule | 分割线 | `---` | minus | hr, divider, line, fengexian, fgx | ✗ |

`filterBlocks` 的行为规则：
1. `query` 先 `trim()` 再转小写；结果为空字符串时，原序返回全部条目。
2. 满足以下任一条件即为匹配：`label` 包含 query；某个 keyword 以 query 开头。
3. 排序：`label` 以 query 开头 → keyword 以 query 开头 → `label` 包含 query；同一档内保持 catalog 原序（稳定排序）。
4. 不修改传入的数组，总是返回新数组。

### 4.2 `blocks/blockActions.ts`
```ts
import type { ChainedCommands, Editor } from '@tiptap/react'
export interface BlockAction {
  apply(chain: ChainedCommands): ChainedCommands // 只拼接命令，不调用 run()
  isActive(editor: Editor): boolean
}
export const BLOCK_ACTIONS: Record<BlockId, BlockAction>
```
- 由调用方决定链头和执行时机，这样“删除 `/查询` 文字 + 转换块类型”就在**同一个事务**里完成，撤销一次即可回退：
  - 命令菜单：`BLOCK_ACTIONS[id].apply(editor.chain().focus().deleteRange(range)).run()`
  - 工具条：`BLOCK_ACTIONS[id].apply(editor.chain().focus()).run()`
- 映射：`paragraph → setParagraph()`，`headingN → setHeading({ level: N })`（注意是 set 不是 toggle），列表、引用、代码块用对应的 `toggle*`，`horizontalRule → setHorizontalRule()`。
- `isActive`：`paragraph` 只有在不处于任何列表、引用和代码块中时才算激活。

### 4.3 `marks/markCatalog.ts`【纯逻辑】与 `marks/markActions.ts`
```ts
export type MarkId = 'bold' | 'italic' | 'underline' | 'strike' | 'code'
export interface Shortcut { key: string; mod: boolean; shift: boolean }
export interface MarkCatalogItem { id: MarkId; label: string; shortcut: Shortcut }
export const MARK_CATALOG: readonly MarkCatalogItem[]
export function formatShortcut(s: Shortcut, platform: 'mac' | 'other'): string
// mac: '⌘⇧X'；other: 'Ctrl+Shift+X'。key 一律显示为大写。
```
快捷键（与 Tiptap 默认一致）：加粗 Mod+B，斜体 Mod+I，下划线 Mod+U，删除线 Mod+Shift+S，行内代码 Mod+E。

`markActions.ts`：`export const MARK_ACTIONS: Record<MarkId, { toggle(chain: ChainedCommands): ChainedCommands; isActive(editor: Editor): boolean }>`

### 4.4 `logic/titleKeyboard.ts`【纯逻辑】
```ts
export interface TitleKeyInput { key: string; shiftKey: boolean; isComposing: boolean; caretAtEnd: boolean }
export function resolveTitleKey(e: TitleKeyInput): 'focusBody' | 'none'

export interface BodyKeyInput { key: string; isComposing: boolean; selectionEmpty: boolean; atDocStart: boolean; docEmpty: boolean }
export function resolveBodyKey(e: BodyKeyInput): 'focusTitle' | 'none'

export function sanitizeTitle(raw: string): string // 把 \r\n 和 \n 替换为一个空格
```
规则：
- `isComposing === true`（中文输入法组字中）时一律返回 `'none'`。**这是最容易出 bug 的地方，必须有测试。**
- 标题：`Enter` 且没按 Shift → `focusBody`；`ArrowDown` 且光标在末尾 → `focusBody`；其余情况 → `none`。
- 正文：`ArrowUp` 且 `atDocStart` 且选区为空 → `focusTitle`；`Backspace` 且 `docEmpty` → `focusTitle`；其余情况 → `none`。

### 4.5 `logic/listNavigation.ts`【纯逻辑】
```ts
export function nextIndex(current: number, delta: 1 | -1, length: number): number
// 首尾循环；length 为 0 时返回 -1；current 为 -1 时，delta=1 → 0，delta=-1 → length-1
```

### 4.6 `logic/link.ts`【纯逻辑】
```ts
export function normalizeHref(input: string): string | null
```
- 先 `trim()`，为空则返回 `null`。
- 协议白名单：`http:`、`https:`、`mailto:`（大小写不敏感）；以 `/` 或 `#` 开头的相对地址原样返回。
- 有其他协议（如 `javascript:`、`data:`、`vbscript:`）→ 返回 `null`。
- 没有协议的情况（如 `example.com/a`）→ 补上 `https://`。
- 含空白字符 → 返回 `null`。

### 4.7 `extensions/createEditorExtensions.ts`
```ts
export interface EditorExtensionOptions {
  doc: Y.Doc
  cursor: { awareness: Awareness; user: { name: string; color: string } } | null
  onExitTop: () => void   // TitleBridge 回调：焦点回到标题
}
export function createEditorExtensions(o: EditorExtensionOptions): AnyExtension[]
```
装配内容（顺序无关）：
- `StarterKit.configure({ undoRedo: false, link: { openOnClick: false, autolink: true, defaultProtocol: 'https' } })` —— **修复**：v3 中原来的 `history: false` 是无效键。
- `Collaboration.configure({ document: o.doc, field: 'tiptap-content' })`（原样保留）
- `TextStyle`、`FontFamily`（原样保留）
- `TaskList`、`TaskItem.configure({ nested: true })`（来自 `@tiptap/extension-list`）
- `Placeholder.configure({ placeholder: ({ node }) => node.type.name === 'heading' ? \`标题 ${node.attrs.level}\` : '输入 / 唤起命令…', showOnlyCurrent: true })`（来自 `@tiptap/extensions`）
- `SlashCommand`、`TitleBridge.configure({ onExitTop })`
- `o.cursor` 不为空时加入 `CustomCursor.configure(o.cursor)`，条件与现在相同（已登录、已挂载、provider 存在）。

### 4.8 UI 组件
| 组件 | 职责 | 关键行为 |
|---|---|---|
| `DocTitle` | `value`、`onChange`、`onFocusBody`、`readOnly?` | textarea 根据 `scrollHeight` 自动增高；`onChange` 前先调用 `sanitizeTitle`；`onKeyDown` 用 `resolveTitleKey` 判定，结果为 `focusBody` 时 `preventDefault` 并回调；用 `forwardRef` 暴露 `focusEnd()` |
| `FontBar` | 接收 `editor` | `BubbleMenu`（`@tiptap/react/menus`）；`shouldShow` 条件：`editor.isEditable` 且选区非空且不在代码块内；从 `MARK_CATALOG` 渲染按钮，并加上链接按钮和“文本类型”下拉 |
| `LinkEditor` | 工具条内的输入态 | Enter 时用 `normalizeHref` 校验，`null` 则输入框显示错误态且不提交；Esc 取消并把焦点还给编辑器；已有链接时显示“移除”按钮（`unsetLink`） |
| `SlashMenu` | `items`、`command`、`ref` 暴露 `onKeyDown` | ↑↓ 用 `nextIndex`，Enter 执行，Esc 关闭；`items` 变化时高亮回到 0；没有结果时显示“无匹配项” |
| `SlashCommand` | suggestion 配置 | `char: '/'`；`allow` 条件：`editor.isEditable` 且不在代码块内；`items: ({query}) => filterBlocks(BLOCK_CATALOG, query)`；用 `ReactRenderer` 渲染到 `document.body`，用 `@floating-ui/dom` 的 `computePosition` + `flip` + `shift` 定位到 `clientRect` |
| `TitleBridge` | 正文顶部的键盘桥接 | 在 `addKeyboardShortcuts` 中处理 ArrowUp / Backspace，判定交给 `resolveBodyKey`，结果为 `focusTitle` 时调用 `onExitTop` 并返回 `true` |

### 4.9 测试锚点（`data-testid`）
浏览器验收和以后的端到端测试都依赖这些锚点，**名称不能改**：

`doc-title`，`doc-body`（通过 `editorProps.attributes` 加在 ProseMirror 根节点上），`bubble-menu`，`bubble-btn-{markId}`，`bubble-link`，`bubble-link-input`，`bubble-link-remove`，`bubble-type-trigger`，`bubble-type-item-{blockId}`，`slash-menu`，`slash-item-{blockId}`，`slash-empty`。

---

## 5. 视觉规范

### 5.1 新增主题变量（`globals.scss`，只新增）
| 变量 | `:root` | `[data-theme='dark']` |
|---|---|---|
| `--text-secondary` | `#8a8a8a` | `#8f8f8f` |
| `--accent-color` | `#2f6feb` | `#5b8def` |
| `--selection-bg` | `rgba(47, 111, 235, 0.18)` | `rgba(91, 141, 239, 0.28)` |

其余颜色复用现有变量：`--bg-color` `--text-color` `--border-color` `--hover-bg` `--card-bg` `--shadow-color`。

### 5.2 布局（`Editor.module.scss`）
- `.editorWrapper` 作为**唯一的滚动容器**：`height: 100%; overflow-y: auto;`，删除 `padding: 0 18rem`、`gap` 和 `.content` 的边框、圆角、独立滚动。
- 内容列 `.column`：`max-width: 720px; margin: 0 auto; padding: 64px clamp(16px, 6vw, 96px) 30vh;`
- 标题和正文之间间距 `24px`。

### 5.3 排版（`styles/_prose.scss`，作用于 `.ProseMirror`）
| 元素 | 字号 / 行高 | 字重 | 上外边距 |
|---|---|---|---|
| 文档标题（textarea） | 40px / 1.25 | 700 | — |
| h1 | 30px / 1.3 | 700 | 1.6em（首个元素为 0） |
| h2 | 24px / 1.35 | 600 | 1.4em |
| h3 | 20px / 1.4 | 600 | 1.2em |
| 正文 p / li | 16px / 1.75 | 400 | 0.5em |

- 行内 `code`：`0.9em` 等宽字体，`--hover-bg` 背景，padding `0.15em 0.4em`，圆角 4px。
- `pre`：`--hover-bg` 背景，圆角 8px，padding 16px，可横向滚动。
- `blockquote`：左边框 3px `--border-color`，`padding-left: 1em`，文字颜色 `--text-secondary`。
- `a`：`--accent-color`，悬停时显示下划线。
- `hr`：1px `--border-color`，上下外边距 1.5em。
- 任务清单：`ul[data-type='taskList']` 去掉列表符号，每项为 checkbox + 内容横向排列；已完成项的文字用 `--text-secondary` 并加删除线。
- `::selection`：`--selection-bg`。
- 占位提示：`p.is-empty::before` 显示 `attr(data-placeholder)`，颜色 `--text-secondary`，`pointer-events: none`，浮在左侧（`float: left; height: 0`）。

### 5.4 浮层（工具条与命令菜单共用）
- 背景 `--card-bg`，1px `--border-color` 边框，圆角 8px，阴影 `0 4px 16px var(--shadow-color)`。
- 工具条：高 36px，按钮 28×28，图标 16px，按钮间距 2px，分组之间用 1px 竖线分隔。按钮默认透明背景，悬停或激活时显示 `--hover-bg`。
- 命令菜单：宽 280px，最大高度 360px（可滚动），每项高 32px；高亮项为 `--hover-bg`；底部提示条 12px `--text-secondary`。
- 出现动画：`opacity` + `translateY(4px)`，120ms。尊重 `prefers-reduced-motion`。

### 5.5 必须处理的全局样式陷阱
`globals.scss` 中的全局规则会污染编辑器，必须在**组件内**用类选择器覆盖，不能修改全局规则：
1. `button { background: var(--primary-color); padding: 8px 16px; border … }` —— 工具条和菜单的按钮必须重置 `background`、`color`、`border`、`padding`、`border-radius` 和 `:hover`。
2. `textarea { border; padding; border-radius; :focus box-shadow }` —— 标题 textarea 必须重置为无边框、无内边距、无阴影、`resize: none`、背景透明。
3. `* { transition: background-color .3s … }` —— 浮层和菜单项要设为 `transition: none` 或自己的 120ms，否则高亮切换会拖影。
4. `@media (max-width: 768px) { * { font-size: 1rem } }` —— 会把所有标题压成 1rem。在 `.editorWrapper` 内设置 `* { font-size: inherit }`，再写各元素的具体字号。
5. `a { color: var(--primary-color) }` —— 正文链接要用 `--accent-color` 覆盖。

### 5.6 协作光标（`CustomCursor.css`，只改样式）
名字标签改为 11px、圆角 4px、padding `1px 5px`。背景色由 `CustomCursor.ts` 通过行内 `style="background-color: …"` 注入，会覆盖 CSS 里的 `black`，所以只改尺寸和圆角，不要动颜色。远端选区背景 `.yjs-selection` 保持原样。

---

## 6. 任务分解

每个任务的通用完成标准：**7.1 的质量门禁全部通过，并且提交中只包含本任务列出的文件。**

### T1 依赖与测试脚本 · `chore(editor): 声明编辑器依赖并增加单元测试脚本`
- 在仓库根目录执行：
  `npm install @tiptap/suggestion@^3.20.5 @tiptap/extension-list@^3.20.5 @tiptap/extensions@^3.20.5 @tiptap/extension-bubble-menu@^3.20.5 @floating-ui/dom@^1.7.6`
  （除 suggestion 外都已作为间接依赖存在，这里只是显式声明；Tiptap 所有包必须保持同一个 3.20.x 版本）
- `package.json` 新增脚本：`"test:editor": "node --test \"tests/editor/*.test.mjs\""`。不要改现有的 `test` 脚本。
- 注意：`postinstall` 会执行 `prisma generate`（postgres），这是现有行为；本地开发时 `npm run dev` 会再生成 sqlite 版本。
- 验证：`npm ls @tiptap/core` 只出现一个版本；`npx tsc --noEmit` 通过。

### T2 主题变量与正文排版 · `feat(editor): 极简布局与正文排版`
- 文件：`globals.scss`（只新增 5.1 的变量）、`Editor.module.scss`、`styles/_prose.scss`、`TiptapEditor.tsx`（只调整 JSX 结构和 className，暂时保留旧 FontBar 和 input 标题）。
- 完成 5.2、5.3、5.5 第 4–5 条。
- 验证：浅色和深色在 1440 / 768 / 375 宽度下手动检查各类块元素，符合第 5 节；编辑器的 scss 中没有十六进制颜色：`Get-ChildItem src/components/Editor,src/components/FontBar -Recurse -Filter *.scss | Select-String '#[0-9a-fA-F]{3,8}\b'` 结果为空。

### T3 修正撤销配置 · `fix(editor): 关闭与协作冲突的本地撤销`
- `StarterKit.configure({ history: false } as any)` 改为 `StarterKit.configure({ undoRedo: false })`，同时去掉 `as any`。
- 验证：控制台不再出现 Collaboration 与 UndoRedo 的冲突警告；Ctrl+Z / Ctrl+Shift+Z 仍然可用（由 Collaboration 内置的 Yjs 撤销提供）。

### T4 抽取扩展装配 · `refactor(editor): 抽取扩展装配入口`
- 新增 `createEditorExtensions.ts`，把 `TiptapEditor.tsx` 中现有的扩展原样迁移过去（这一步**不新增任何扩展**，`onExitTop` 先传空函数）。
- 验证：行为与 T3 完成时完全一致；`TiptapEditor.tsx` 中不再 import 任何扩展包。

### T5 纯逻辑与单元测试 · `feat(editor): 增加块与样式目录及纯逻辑测试`
- 新增 4.1、4.3（只含 catalog）、4.4、4.5、4.6 的纯逻辑文件，以及 `tests/editor/*.test.mjs`（测试用例见 7.2）。
- 测试直接 import 源文件，例如 `import { filterBlocks, BLOCK_CATALOG } from '../../src/components/Editor/blocks/blockCatalog.ts'`。
- 验证：`npm run test:editor` 全部通过，且用例数不少于 7.2 列出的数量。

### T6 标题 · `feat(editor): 标题自动换行并与正文键盘衔接`
- 新增 `DocTitle`、`TitleBridge`，在 `createEditorExtensions` 中接上 `onExitTop`，并在 `TiptapEditor.tsx` 中替换掉原来的 `<input>`。
- 保留现有的去抖保存逻辑 `handleChangeTitle` 和 `localTitle` 状态流，不要改动。
- 验证：验收清单 A1–A5。

### T7 浮动工具条 · `feat(editor): 选中文字浮动工具条`
- 新增 `blockActions.ts`、`markActions.ts`、`BlockIcon.tsx`、`LinkEditor.tsx`，把 `FontBar` 重写为 BubbleMenu，并从原来的绝对定位布局中移除。
- 验证：验收清单 A6–A13。

### T8 命令菜单与任务清单 · `feat(editor): 斜杠命令菜单与任务清单`
- 新增 `SlashCommand/*`，在 `createEditorExtensions` 中加入 TaskList、TaskItem、Placeholder 和 SlashCommand。
- 验证：验收清单 A14–A22。

### T9 验收证据 · `docs(editor): 记录极简编辑页验收结果`
- 截图放到 `docs/design/doc-editor-minimal/evidence/`，命名为 `{light|dark}-{1440|768|375}-{场景}.png`。
- 在本文件末尾追加“验收记录”：每条验收项标注 通过 / 失败 / 未验证 和证据文件。**没做的就写“未验证”，不能写“通过”。**

---

## 7. 检测体系

### 7.1 质量门禁（每个任务都要跑）
```powershell
npx eslint <本任务改动或新增的 ts/tsx 文件>
npx tsc --noEmit
npm run test:editor        # T5 及之后
git diff --check
```

### 7.2 单元测试最低用例
| 文件 | 必须覆盖 |
|---|---|
| `blockCatalog.test.mjs`（≥ 8） | id 唯一；每项字段非空（paragraph 的 hint 除外）；空查询返回全部且保持原序；`'bt'` 命中 3 个标题；`'h2'` 第一个结果是 heading2；`'标题'` 命中 3 个；`'  H1 '` 能正确 trim 并忽略大小写；无匹配返回 `[]`；不修改传入数组 |
| `markCatalog.test.mjs`（≥ 4） | id 唯一；mac 格式 `⌘B`；other 格式 `Ctrl+Shift+S`；key 显示为大写 |
| `titleKeyboard.test.mjs`（≥ 8） | Enter → focusBody；Shift+Enter → none；**组字中 Enter → none**；ArrowDown 在末尾 / 不在末尾；正文 ArrowUp 在文档开头 / 有选区；Backspace 文档为空 / 不为空；**正文组字中 → none**；`sanitizeTitle` 处理 `\n` 和 `\r\n` |
| `listNavigation.test.mjs`（≥ 5） | 向下到末尾后回到 0；向上到 0 后回到末尾；length 0 → -1；current -1 两个方向 |
| `link.test.mjs`（≥ 8） | 空白 → null；`https://a.com` 原样返回；`a.com` → `https://a.com`；`mailto:x@y.z` 通过；`/docs`、`#h` 通过；`javascript:alert(1)` → null；`JavaScript:` 大小写变体 → null；`data:` → null；含空格 → null |

### 7.3 浏览器验收清单
在本地 `npm run dev`、未登录（本地模式）下完成，深色项需切换主题后检查。

| ID | 操作 | 期望 |
|---|---|---|
| A1 | 输入超长标题 | 自动换行，高度随内容增长，没有滚动条 |
| A2 | 标题中按 Enter | 焦点到正文开头，标题中没有换行 |
| A3 | 标题中用中文输入法组字时按 Enter 上屏 | 只上屏文字，焦点不跳走 |
| A4 | 正文第一行行首按 ↑ | 焦点回到标题末尾 |
| A5 | 粘贴多行文本到标题 | 变成一行，换行被替换为空格；刷新后标题保留 |
| A6 | 选中一段文字 | `bubble-menu` 出现在选区上方，不遮挡选区 |
| A7 | 点击加粗 / Ctrl+B | 文字加粗，按钮显示激活态，两种方式一致 |
| A8 | 光标折叠（无选区） / 在代码块内选中 | 工具条不出现 |
| A9 | 悬停按钮 | `title` 显示名称和快捷键（Windows 下为 `Ctrl+…`） |
| A10 | 链接：输入 `example.com` 回车 | 生成 `https://example.com` 链接，点击时不会跳转（openOnClick 为 false） |
| A11 | 链接：输入 `javascript:alert(1)` | 输入框显示错误态，不生成链接 |
| A12 | 选中已有链接 → 移除 | 链接被去掉，文字保留 |
| A13 | 文本类型下拉选择“标题 2” | 当前块变为 h2，下拉中“标题 2”显示为当前项 |
| A14 | 空行输入 `/` | `slash-menu` 出现在光标下方，列出 10 项 |
| A15 | 输入 `/bt` | 只剩 3 个标题项 |
| A16 | ↑↓ 循环，Enter 选择“无序列表” | 转为列表，`/bt` 文字被删除；**按一次 Ctrl+Z 恢复原状** |
| A17 | Esc / 输入 `/zzz` | 菜单关闭 / 显示 `slash-empty` |
| A18 | 页面底部输入 `/` | 菜单自动翻转到光标上方，不被裁切 |
| A19 | 代码块中输入 `/` | 不弹出菜单 |
| A20 | 任务清单勾选 | 文字变灰并加删除线，刷新后状态保留 |
| A21 | Markdown 快捷输入：`## `、`- `、`[] `、`> `、```` ``` ````、`---` | 分别转换为对应块 |
| A22 | 空文档 | 显示占位提示“输入 / 唤起命令…”；切到 h1 后显示“标题 1” |
| A23 | 深色主题 | 页面、工具条、菜单、代码块、引用都没有刺眼的浅色块 |
| A24 | 375px 宽度 | 没有横向滚动，工具条完整显示在视口内 |

### 7.4 协作回归（需要登录和 Liveblocks 环境）
两个浏览器 profile 登录到同一个文档：
- R1 一方输入，另一方实时看到；协作光标标签样式正确。
- R2 一方用 `/` 转换块类型，另一方同步；一方按 Ctrl+Z 只撤销自己的修改。
- R3 viewer 角色：不出现工具条和命令菜单，正文不可编辑。

> 如果没有 Liveblocks 环境，R1–R3 在验收记录中标注**未验证**并说明原因。不允许用本地模式的结果代替。

---

## 8. 扩展指南（以后怎么加功能）

### 8.1 新增一种块（例如 Callout）
1. 如果需要新节点：在 `createEditorExtensions.ts` 中注册扩展（只改这一处）。
2. `blockCatalog.ts`：在 `BlockId` 和 `IconKey` 中加入新值，并在 `BLOCK_CATALOG` 中加一条。
3. `blockActions.ts`：补上实现（不补的话 `tsc` 会报错，这是故意的设计）。
4. `BlockIcon.tsx`：补上图标映射。
5. `_prose.scss`：补上排版样式。
6. `blockCatalog.test.mjs`：补上关键词命中用例。

命令菜单和工具条下拉会**自动出现**新项，无需改动 UI 组件。

### 8.2 新增一个行内样式（例如高亮）
`MarkId` + `MARK_CATALOG` → `MARK_ACTIONS` → 注册扩展（如 `@tiptap/extension-highlight`，已在 node_modules 中）→ 图标映射 → 测试。

### 8.3 路线图（已确认暂不做，预留了接入点）
| 功能 | 接入点 | 备注 |
|---|---|---|
| 块拖拽手柄 | `createEditorExtensions` + `@tiptap/extension-drag-handle-react` | 必须验证与 Yjs 同步和撤销的兼容性，按 7.4 的标准验收 |
| 标题元信息行 | `DocTitle` 下方新增组件 | 数据来自现有 store，属于独立任务 |
| 表格 / 图片 | catalog + actions | 图片需要与现有存储方案对接，需单独设计 |
| 端到端自动化 | 4.9 的 `data-testid` | 可以直接把 7.3 的清单转成 Playwright 用例 |

---

## 9. 风险与遗留问题

| 类型 | 内容 | 处理 |
|---|---|---|
| 风险 | 中文输入法组字期间按键被误判 | 4.4 规定组字中一律返回 `none`，并且有单元测试和 A3 |
| 风险 | 远端更新导致工具条闪烁 | `shouldShow` 只依赖本地选区和可编辑状态 |
| 风险 | Tiptap 版本不一致导致 `Duplicate extension` 或 schema 错误 | T1 强制所有 Tiptap 包使用同一版本，并用 `npm ls` 检查 |
| 风险 | 全局样式污染 | 5.5 逐条覆盖 |
| 遗留（不在范围内） | viewer 角色仍然可以编辑标题（原来就是如此） | 记录在案，待产品决定 |
| 遗留（不在范围内） | `src/components/ToolBar/ToolBar.tsx` 是空组件（死代码） | 不删除 |
| 遗留（不在范围内） | `package.json` 的 `test` 脚本指向不存在的 `tests/*.test.cjs` | 不修改，另外增加 `test:editor` |
| 遗留（不在范围内） | `src/components/Editor/EditorLoading.module.scss` 含十六进制颜色（`#2563eb`、`#3b82f6`） | 属 1.2 禁止修改文件，记录不改 |
| 遗留（不在范围内） | `src/components/LocalEditor/LocalEditor.module.scss` 外层卡片容器在深色主题下仍为浅色外框（`#f5f5f7` / `#ffffff`） | 属 1.2 禁止修改与 1.3 非目标（外层卡片容器样式），记录不改 |

---

## 10. 决策记录
| 日期 | 决策 / 问题 | 结论 |
|---|---|---|
| 2026-12-21 | 风格、依赖、元信息行、拖拽 | 见 0.3 |
| 2026-12-21 | `npm install @tiptap/suggestion@^3.20.5 …` 直接安装会解析至新发布的 `3.35.3`，与仓库既有 `3.20.5` 产生双版本风险 | 先以 `3.20.5` 精确写入 lockfile 再恢复 `^3.20.5` 声明，`npm ls @tiptap/core` 确认全树仅 `3.20.5` 单一版本 |
| 2026-12-21 | 5.6 `CustomCursor.css` 样式调整未在第 6 节单独分配任务号 | 归入 T2 视觉样式任务一并提交 |

---

## 11. 验收记录

- **验收日期**：2026-12-22
- **验收环境**：Windows · Node `v24.14.0` · 本地 `next dev`（`http://localhost:3000/workspace`，未登录本地模式）
- **自动化门禁结果**：
  - `npm ls @tiptap/core`：通过（全树仅单一版本 `@tiptap/core@3.20.5`）
  - `npx eslint`（全部改动/新增 `ts` / `tsx` 文件）：通过（0 error, 0 warning）
  - `npx tsc --noEmit`：通过
  - `npm run test:editor`：通过（37 / 37 用例全绿，覆盖 `blockCatalog` 10 例、`markCatalog` 4 例、`titleKeyboard` 9 例、`listNavigation` 5 例、`link` 9 例）
  - SCSS 十六进制颜色扫描：本次改动与新增的所有 `.scss` 文件均无十六进制颜色（仅禁改文件 `EditorLoading.module.scss` 存在既有硬编码色值，已记入第 9 节）
  - 浏览器控制台检查（T3）：通过（无 `Duplicate extension` 及 `Collaboration` / `UndoRedo` 冲突警告）

### 11.1 浏览器验收清单（7.3 · A1–A24）

| ID | 状态 | 实测摘要 | 证据文件 |
|---|---|---|---|
| A1 | 通过 | 超长标题自动换行，高度从单行 `51px` 自适应增至 4 行 `201px`，无滚动条 | [evidence/light-1440-prose.png](evidence/light-1440-prose.png) |
| A2 | 通过 | 标题按 `Enter` 焦点移入 `[data-testid="doc-body"]` 首段（`pCount = 1`，不拆分段落），标题无 `\n` | `tests/editor/titleKeyboard.test.mjs`、浏览器实测 |
| A3 | 未验证 | 浏览器自动化沙箱无法驱动宿主机物理中文输入法组字；`isComposing === true` 返回 `none` 已由 `tests/editor/titleKeyboard.test.mjs` 单元测试验证，物理输入法待人工复核 | `tests/editor/titleKeyboard.test.mjs` |
| A4 | 通过 | 正文首行行首（空文档与非空首行 `Home`）按 `↑` 及空文档按 `Backspace` 均将焦点移回 `[data-testid="doc-title"]` 末尾 | `tests/editor/titleKeyboard.test.mjs`、浏览器实测 |
| A5 | 通过 | 粘贴含 `\r\n` 与 `\n` 的多行文本到标题后自动归一为空格单行文本，等待 500ms 去抖后刷新页面标题完整保留 | `tests/editor/titleKeyboard.test.mjs`、浏览器实测 |
| A6 | 通过 | 选中正文文字后 `[data-testid="bubble-menu"]` 出现在选区上方（`bottom = 688.98 <= selectionTop = 693.98`），不遮挡选区 | [evidence/light-1440-bubble-menu.png](evidence/light-1440-bubble-menu.png) |
| A7 | 通过 | 点击 `bubble-btn-bold` 与按 `Ctrl+B` 均可切换 `<strong>` 加粗状态，`aria-pressed` 激活态一致 | [evidence/light-1440-bubble-menu.png](evidence/light-1440-bubble-menu.png) |
| A8 | 通过 | 光标折叠无选区及在 `pre > code` 代码块内选中文字时，`bubble-menu` 均不出现 | 浏览器实测 |
| A9 | 通过 | Windows 下按钮 `title` 正确显示名称与快捷键（如 `加粗 (Ctrl+B)`、`删除线 (Ctrl+Shift+S)`） | `tests/editor/markCatalog.test.mjs`、浏览器实测 |
| A10 | 通过 | 链接输入框输入 `example.com` 并按 `Enter` 生成 `<a href="https://example.com">`，不丢失选中文本，点击链接不跳转（`openOnClick: false`） | [evidence/light-1440-prose.png](evidence/light-1440-prose.png) |
| A11 | 通过 | 输入 `javascript:alert(1)` 回车后输入框呈 `aria-invalid="true"` 错误红框态且不生成 `<a>` 链接 | [evidence/light-1440-link-error.png](evidence/light-1440-link-error.png) |
| A12 | 通过 | 选中已有链接打开编辑态出现 `bubble-link-remove`，点击后移除 `<a>` 标签并完整保留原文字 | 浏览器实测 |
| A13 | 通过 | 文本类型下拉选择“标题 2”/“标题 3”后当前块转换为对应 `h2`/`h3`，`bubble-type-trigger` 同步显示当前类型名 | [evidence/light-1440-prose.png](evidence/light-1440-prose.png) |
| A14 | 通过 | 空行输入 `/` 在光标下方弹出 `[data-testid="slash-menu"]`（`cursorY = 270`，`menuY = 300`），完整列出 10 项 | [evidence/light-1440-slash-menu.png](evidence/light-1440-slash-menu.png) |
| A15 | 通过 | 输入 `/bt` 后菜单精确过滤为 `heading1`、`heading2`、`heading3` 共 3 个标题项 | `tests/editor/blockCatalog.test.mjs`、浏览器实测 |
| A16 | 通过 | `↑↓` 首尾循环切换高亮，选中“无序列表”按 `Enter` 转为 `<ul><li>` 并删除 `/`；按一次 `Ctrl+Z` 同时回退列表转换与 `/` 删除 | 浏览器实测 |
| A17 | 通过 | 输入无匹配查询显示 `[data-testid="slash-empty"]`（“无匹配项”），按 `Esc` 关闭菜单 | 浏览器实测 |
| A18 | 通过 | 视口底部（`cursorY = 801.98`）输入 `/` 时菜单自动翻转至光标上方（`menuY = 438.98..798.98`），完整显示不被裁切 | [evidence/light-1440-slash-flip.png](evidence/light-1440-slash-flip.png) |
| A19 | 通过 | 在 `pre > code` 代码块内输入 `/` 不弹出命令菜单 | 浏览器实测 |
| A20 | 通过 | 任务清单勾选后写入 `data-checked="true"`，文字呈 `--text-secondary` 灰色并带删除线，刷新页面后勾选状态保留 | [evidence/light-1440-prose.png](evidence/light-1440-prose.png) |
| A21 | 通过 | Markdown 快捷输入 `## `、`- `、`[] `、`> `、```` ``` ````、`---` 分别转换为 `h2`、无序列表、任务清单、引用、代码块、分割线 | [evidence/light-1440-prose.png](evidence/light-1440-prose.png) |
| A22 | 通过 | 空文档段落显示占位提示“输入 / 唤起命令…”，切换至空 `h1` 后显示“标题 1” | [evidence/light-1440-empty.png](evidence/light-1440-empty.png) |
| A23 | 通过 | 深色主题下编辑器画布（`#1a1a1a`）、浮动工具条（`#222222`）、命令菜单（`#222222`）、代码块（`#2a2a2a`）、引用与分割线均适配深色变量无刺眼浅色块（注：编辑器外围 `LocalEditor` 容器白框属 1.2 禁止修改 / 1.3 非目标） | [evidence/dark-1440-prose.png](evidence/dark-1440-prose.png)、[evidence/dark-1440-bubble-menu.png](evidence/dark-1440-bubble-menu.png)、[evidence/dark-1440-slash-menu.png](evidence/dark-1440-slash-menu.png)、[evidence/dark-768-prose.png](evidence/dark-768-prose.png) |
| A24 | 通过 | `768px` 下标题与正文层级字号未被全局样式压平；`375px` 宽度下无横向滚动，`bubble-menu`（`x = 47..311 <= 375`）完整处在视口内 | [evidence/light-768-prose.png](evidence/light-768-prose.png)、[evidence/light-375-bubble-menu.png](evidence/light-375-bubble-menu.png)、[evidence/dark-375-bubble-menu.png](evidence/dark-375-bubble-menu.png) |

### 11.2 协作回归清单（7.4 · R1–R3）

| ID | 状态 | 说明 | 证据文件 |
|---|---|---|---|
| R1 | 未验证 | 当前验收环境为未登录本地模式，未配置双浏览器登录会话与 Liveblocks 在线房间；按 7.4 规则不用本地模式结果代替 | — |
| R2 | 未验证 | 同上，需双端登录连接同一 Liveblocks 房间后验证跨端 `/` 转换同步与局部 Yjs 撤销隔离 | — |
| R3 | 未验证 | 同上，需在线房间下分配 `viewer` 角色账号验证只读态 | — |

