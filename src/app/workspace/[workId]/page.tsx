'use client'

import React, { useCallback, useEffect, useState } from "react"
import useEditorStore from "@/app/store/useEditorStore"
import { LiveblocksProvider, RoomProvider } from "@liveblocks/react"
import { LocalEditor } from "@/components/LocalEditor/LocalEditor"
import { checkLocalDoc } from "@/utils/storage/db"
import NotFound from "@/components/NotFound/NotFound"
import { toast } from "@/components/Toast"
import { useSession } from "next-auth/react"
import {
    matchesRoomAccess,
    resolveRoomAccessOutcome,
    type RoomAccessFailureKind,
    type RoomAccessScope,
    type RoomValidationResult
} from "@/utils/collaboration/roomAccess"

const EditorPage = ({
    params
}: {
    params: Promise<{ workId: string }>
}) => {
    const resolvedParams = React.use(params)
    const setRole = useEditorStore(state => state.setRole)
    const toggleId = useEditorStore(state => state.toggleId)
    const { status, data: session } = useSession()
    const isAuthenticated = status === 'authenticated'
    const principal = isAuthenticated ? session?.user?.id ?? '' : 'local'
    // useCallback缓存authEndpoint函数
    const authEndpointFn = useCallback(async (room:string | undefined) => {
        const response = await fetch('/api/liveblocks-auth', {
            method: "POST",
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                room, boardProtocol: 3
            })
        })
        if (!response.ok) throw new Error(await response.text())
        const data = await response.json()
        return data
    }, [])

    // 检查该用户是否有资格进入
    const [accessScope, setAccessScope] = useState<RoomAccessScope | null>(null)
    const [retryCount, setRetryCount] = useState(0)
    const [isRetrying, setIsRetrying] = useState(false)
    useEffect(() => {
        if (status === 'loading') return
        let cancelled = false
        const controller = new AbortController()
        const finish = (
            notFound: boolean,
            role: Parameters<typeof setRole>[0] = null,
            failureKind?: RoomAccessFailureKind
        ) => {
            if (cancelled) return
            toggleId(resolvedParams.workId)
            setRole(role)
            setAccessScope({ roomId: resolvedParams.workId, principal, notFound, failureKind })
            setIsRetrying(false)
        }

        const checkCookie = async () => {
            try {
                if (!isAuthenticated) {
                    const localDoc = await checkLocalDoc(resolvedParams.workId)
                    const outcome = resolveRoomAccessOutcome({ authenticated: false, localDoc })
                    finish(
                        outcome.kind !== 'ok',
                        null,
                        outcome.kind === 'not_found' ? 'not_found' : undefined
                    )
                    return
                }

                const response = await fetch('/api/entry-validations', {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    signal: controller.signal,
                    body: JSON.stringify({
                        roomId: resolvedParams.workId
                    })
                })
                let result: RoomValidationResult | null = null
                try {
                    result = await response.json()
                } catch {
                    result = null
                }
                const outcome = resolveRoomAccessOutcome({
                    authenticated: true,
                    localDoc: false,
                    status: response.status,
                    result
                })
                if (outcome.kind === 'ok') {
                    finish(false, outcome.role)
                    return
                }
                if (outcome.kind === 'service_error') {
                    toast.show('云端房间校验暂时失败，请稍后重试')
                    finish(true, null, 'service_error')
                    return
                }

                finish(true, null, 'not_found')
            }catch (err) {
                if (cancelled) return
                console.error(err)
                toast.show('校验文档访问失败，请稍后重试')
                finish(true, null, 'service_error')
            }
        }
        void checkCookie()
        return () => { cancelled = true; controller.abort() }
    }, [resolvedParams.workId, principal, setRole, toggleId, isAuthenticated, status, retryCount])

    // 检查登录session
    if(status === 'loading') return null
    if (!matchesRoomAccess(accessScope, resolvedParams.workId, principal)) return null
    if(accessScope?.notFound) {
        return (
            <NotFound
                variant={accessScope.failureKind ?? 'not_found'}
                isAuthenticated={isAuthenticated}
                isRetrying={isRetrying}
                onRetry={() => {
                    setIsRetrying(true)
                    setRetryCount(c => c + 1)
                }}
            />
        )
    }
    if(!isAuthenticated) return <LocalEditor />
    return (
        <LiveblocksProvider
            authEndpoint={authEndpointFn}
        >
            <RoomProvider key={`${principal}:${resolvedParams.workId}`} id={resolvedParams.workId}>
                <LocalEditor />
            </RoomProvider>
        </LiveblocksProvider>
    )
}

export default EditorPage
