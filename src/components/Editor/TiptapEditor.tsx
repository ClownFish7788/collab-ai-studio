'use client'

import { EditorContent, useEditor } from "@tiptap/react"
import styles from './Editor.module.scss'
import FontBar from "../FontBar/FontBar"
import DocTitle, { type DocTitleHandle } from "./DocTitle/DocTitle"
import { useEffect, useRef, useCallback, useState } from "react"
import useDebounce from "@/hooks/useDebounce"
import useEditorStore from "@/app/store/useEditorStore"
import * as Y from "yjs"
import { LiveblocksYjsProvider } from "@liveblocks/yjs"
import { createEditorExtensions } from "./extensions/createEditorExtensions"
import useNetworkStore from "@/app/store/useNetworkStore"
import { getTitle, updateTitle as updateTitle_db } from "@/utils/storage/db"
import { useUserStore } from "@/app/store/useUserStore"
import { randomHexColor } from "@/utils/randomColor"
import { toast } from "@/components/Toast"

const TiptapEditor = ({doc, provider}: {
    doc:Y.Doc,
    provider: LiveblocksYjsProvider | null
}) => {
    const { id, updateTitle } = useEditorStore(state => state)
    const title = useEditorStore(state => state.title)
    const role = useEditorStore(state => state.role) //用户身份
    const isOpenNetwork = useNetworkStore(state => state.isOpenNetwork)
    const titleRef = useRef<DocTitleHandle | null>(null)
    const isLogin = useUserStore(state => state.isLogin) // 是否登录
    const isCloudConnected = isLogin && provider !== null
    const username = useUserStore(state => state.name)
    const [isMounted, setIsMounted] = useState(false)
    const [localTitle, setLocalTitle] = useState('')
    const [exitTarget] = useState(() => new EventTarget())
    useEffect(() => {
        const handleExitTop = () => {
            titleRef.current?.focusEnd()
        }
        exitTarget.addEventListener('exit-top', handleExitTop)
        return () => exitTarget.removeEventListener('exit-top', handleExitTop)
    }, [exitTarget])
    const editor = useEditor({
        editable: role !== 'viewer',
        extensions: createEditorExtensions({
            doc,
            cursor: isCloudConnected && isMounted ? {
                awareness: provider.awareness,
                user: {
                    name: username,
                    color: randomHexColor()
                }
            } : null,
            onExitTop: () => {
                exitTarget.dispatchEvent(new Event('exit-top'))
            },
        }),
        editorProps: {
            attributes: {
                'data-testid': 'doc-body',
                spellcheck: "false",
                autocapitalize: "off",
                autocomplete: "off",
                autocorrect: "off",
            },
        },
        immediatelyRender: false
    })
    // 初始化数据
    const initTitle = useCallback(async (id: string) => {
        let title = await getTitle(id)
        if (isCloudConnected) {
            const response = await fetch(`/api/title?id=${id}`)
            if (response.ok) {
                const data = await response.json()
                if (typeof data?.title === 'string' && data.title.trim()) {
                    title = data.title
                }
            }
        }
        updateTitle(title)
        updateTitle_db(id, title)
    }, [updateTitle, isCloudConnected])
    // 通过id获取数据
    useEffect(() => {
        initTitle(id as string)
    }, [id, initTitle]) 
    // 初始化title
    useEffect(() => {
        setLocalTitle(title)
    }, [title])
    // 上传更改title
    const handleChangeTitle = useDebounce((newTitle: string) => {
        try {
            updateTitle(newTitle)
            updateTitle_db(id, newTitle)
            if(isCloudConnected) {
                fetch('/api/title', {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify({
                        id,
                        title: newTitle
                    })
                })
            }
        } catch(err) {
            console.error(err)
            toast.show('标题同步失败，请稍后重试')
        }
    }, 500)
    const toggleNetworkStatus = useNetworkStore(state => state.toggleNetworkStatus)
    useEffect(() => {
        if(!provider || !isLogin) return
        async function togglePauseNetwork () {
            if(!isOpenNetwork) {
                try {
                    provider?.awareness.setLocalState(null) // 关闭时清除本地 presence，停止广播光标位置
                    await provider?.pause()
                    toggleNetworkStatus('disconnected')
                }catch (err) {
                    console.error(err)
                    toast.show('暂停协同连接失败')
                }
            } else {
                provider?.unpause()
                toggleNetworkStatus('connected')
            }
        }
        togglePauseNetwork()
    }, [isOpenNetwork, provider, toggleNetworkStatus, isLogin])

    useEffect(() => {
        setIsMounted(true)
    }, [])

    if (!editor || !isMounted) {
        return null
    }
    return (
        <div className={styles.editorWrapper}>
            <div className={styles.column}>
                <DocTitle
                    ref={titleRef}
                    value={localTitle ?? ''}
                    onChange={(nextTitle) => {
                        setLocalTitle(nextTitle)
                        handleChangeTitle(nextTitle)
                    }}
                    onFocusBody={() => {
                        if (editor.isEditable) {
                            editor.commands.focus('start')
                            if (!editor.isDestroyed) {
                                editor.view.focus()
                            }
                        }
                    }}
                />
                <div className={styles.body}>
                    <EditorContent editor={editor} />
                    <FontBar editor={editor} />
                </div>
            </div>
        </div>
    )
}

export default TiptapEditor
