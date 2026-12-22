'use client'

import React, { useCallback, useEffect, useState } from "react"
import useEditorStore, { type Role } from "@/app/store/useEditorStore"
import { LiveblocksProvider, RoomProvider } from "@liveblocks/react"
import { LocalEditor } from "@/components/LocalEditor/LocalEditor"
import { checkLocalDoc } from "@/utils/storage/db"
import NotFound from "@/components/NotFound/NotFound"
import { EditorLoading } from "@/components/Editor/EditorLoading"
import { toast } from "@/components/Toast"
import { useSession } from "next-auth/react"
import { collectLocalDocumentClaimPayload } from "@/utils/collaboration/localDocClaimClient"
import {
    matchesRoomAccess,
    resolveRoomAccessOutcome,
    type RoomAccessFailureKind,
    type RoomAccessScope,
    type RoomValidationResult
} from "@/utils/collaboration/roomAccess"

async function withClaimLock<T>(workId: string, fn: () => Promise<T>): Promise<T> {
    if (typeof navigator !== 'undefined' && navigator.locks?.request) {
        return navigator.locks.request(`doc-cloud-claim-${workId}`, fn)
    }
    return fn()
}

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
    const [isClaiming, setIsClaiming] = useState(false)
    const [claimErrorMessage, setClaimErrorMessage] = useState<string | null>(null)
    const [forceLocalMode, setForceLocalMode] = useState(false)

    useEffect(() => {
        setForceLocalMode(false)
        setClaimErrorMessage(null)
        setIsClaiming(false)
    }, [resolvedParams.workId, principal])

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
            if (failureKind !== 'claim_error') {
                setClaimErrorMessage(null)
            }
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
                const hasLocalDoc = response.status === 404
                    ? await checkLocalDoc(resolvedParams.workId)
                    : false
                const outcome = resolveRoomAccessOutcome({
                    authenticated: true,
                    localDoc: false,
                    hasLocalDoc,
                    status: response.status,
                    result
                })
                if (outcome.kind === 'ok') {
                    finish(false, outcome.role)
                    return
                }
                if (outcome.kind === 'claim_local') {
                    if (cancelled) return
                    setIsClaiming(true)
                    setClaimErrorMessage(null)

                    type ClaimStepResult =
                        | { kind: 'ok'; role: Role }
                        | { kind: 'not_found' }
                        | { kind: 'claim_error'; message: string }

                    let claimResult: ClaimStepResult
                    try {
                        claimResult = await withClaimLock(resolvedParams.workId, async (): Promise<ClaimStepResult> => {
                            const recheckRes = await fetch('/api/entry-validations', {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json"
                                },
                                signal: controller.signal,
                                body: JSON.stringify({
                                    roomId: resolvedParams.workId
                                })
                            })
                            let recheckJson: RoomValidationResult | null = null
                            try {
                                recheckJson = await recheckRes.json()
                            } catch {
                                recheckJson = null
                            }
                            const recheckOutcome = resolveRoomAccessOutcome({
                                authenticated: true,
                                localDoc: false,
                                status: recheckRes.status,
                                result: recheckJson
                            })
                            if (recheckOutcome.kind === 'ok') {
                                return { kind: 'ok', role: recheckOutcome.role }
                            }
                            if (recheckRes.status === 401 || recheckRes.status === 403) {
                                return { kind: 'not_found' }
                            }

                            const payload = await collectLocalDocumentClaimPayload(resolvedParams.workId)
                            const claimRes = await fetch('/api/documents', {
                                method: "POST",
                                headers: {
                                    "Content-Type": "application/json"
                                },
                                signal: controller.signal,
                                body: JSON.stringify({
                                    roomId: payload.roomId,
                                    title: payload.title,
                                    initialYjsUpdateBase64: payload.initialYjsUpdateBase64
                                })
                            })
                            let claimJson: { success?: boolean; error?: string } | null = null
                            try {
                                claimJson = await claimRes.json()
                            } catch {
                                claimJson = null
                            }
                            if (claimRes.ok && claimJson?.success) {
                                return { kind: 'ok', role: 'owner' }
                            }
                            if (claimRes.status === 409) {
                                return { kind: 'not_found' }
                            }
                            return {
                                kind: 'claim_error',
                                message: claimJson?.error || '同步本地文档到云端失败，请稍后重试'
                            }
                        })
                    } catch (claimErr) {
                        if (cancelled || controller.signal.aborted) return
                        console.error(claimErr)
                        claimResult = {
                            kind: 'claim_error',
                            message: '同步本地文档到云端失败，请稍后重试'
                        }
                    } finally {
                        if (!cancelled) {
                            setIsClaiming(false)
                        }
                    }

                    if (cancelled) return
                    if (claimResult.kind === 'ok') {
                        finish(false, claimResult.role)
                        return
                    }
                    if (claimResult.kind === 'not_found') {
                        finish(true, null, 'not_found')
                        return
                    }
                    setClaimErrorMessage(claimResult.message)
                    finish(true, null, 'claim_error')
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
    if (isClaiming) {
        return (
            <EditorLoading
                title="正在同步至云端"
                description="正在将本地离线文档与画板同步到你的云端工作区，请稍候…"
            />
        )
    }
    if (forceLocalMode) {
        return <LocalEditor localOnly />
    }
    if (!matchesRoomAccess(accessScope, resolvedParams.workId, principal)) return null
    if(accessScope?.notFound) {
        return (
            <NotFound
                variant={accessScope.failureKind ?? 'not_found'}
                errorDetail={claimErrorMessage}
                isAuthenticated={isAuthenticated}
                isRetrying={isRetrying}
                onRetry={() => {
                    setIsRetrying(true)
                    setRetryCount(c => c + 1)
                }}
                onOpenLocalFallback={
                    accessScope.failureKind === 'claim_error'
                        ? () => setForceLocalMode(true)
                        : undefined
                }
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
