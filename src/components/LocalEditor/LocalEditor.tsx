'use client'
import AddButton from '../AddButton/AddButton'
import styles from './LocalEditor.module.scss'
import classNames from 'classnames'
import { NetworkStatus } from '../NetworkStatus/NetworkStatus'
import { InviteModal } from '../Modal/InviteModal/InviteModal'
import { RoleModal } from '../Modal/RoleModal/RoleModal'
import Editor from '../Editor/Editor'
import DrawEditor from '../DrawEditor/DrawEditor'
import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import useEditorStore from '@/app/store/useEditorStore'
import { checkAndClearStorageLRU, updateDocumentAccessTime } from '@/utils/storage/storageManager'
import { useUserStore } from '@/app/store/useUserStore'
import { toast } from '@/components/Toast'

export const LocalEditor = ({ localOnly = false }: { localOnly?: boolean }) => {
    const [isModalOpen, setIsModalOpen] = useState(false)
    const [isRoleModalOpen, setIsRoleModalOpen] = useState(false)
    const [hasTldrawInitialized, setHasTldrawInitialized] = useState(false)
    const params = useParams<{workId: string}>()
    const role = useEditorStore(state => state.role)
    const searchParams = useSearchParams()
    const mode = searchParams.get('mode')
    // 根据 mode 切换文档模式
    useEffect(() => {
        if(mode === 'edgeless') {
            setHasTldrawInitialized(true)
        }
    }, [mode])
    // 切换zustand的数据
    const toggleId = useEditorStore(state => state.toggleId)
    useEffect(() => {
        if(params.workId) {
            toggleId(params.workId)
        }
    }, [params.workId, toggleId])
    // 检查indexedDB内存
    useEffect(() => {
        updateDocumentAccessTime(params.workId)
        checkAndClearStorageLRU(params.workId)
    }, [params.workId])
    // 检查是否登录且未强制降级为纯本地模式
    const isLogin = useUserStore(state => state.isLogin)
    const useCloud = isLogin && !localOnly
    const handleOpenInvite = () => {
        if (!isLogin) {
            toast.show('登录后可邀请好友加入房间')
            return false
        }
        if (localOnly) {
            toast.show('当前为本地离线模式，同步上云后可邀请好友')
            return false
        }
        setIsModalOpen(true)
        return true
    }
    return (
            <div className={styles.wrapper}>
                <div className={styles.status}>
                    <div className={styles.statusLeft}>
                        <AddButton
                            msg="邀请好友"
                            handleClick={handleOpenInvite}
                        />
                    </div>
                    <div className={styles.statusCenter}>
                        <div 
                            className={classNames(styles.roleBadge, role ? styles[`role${role.charAt(0).toUpperCase() + role.slice(1)}`] : undefined)}
                            onClick={() => setIsRoleModalOpen(true)}
                        >
                            {role === 'owner' ? '拥有者' : role === 'collaborator' ? '合作者' : role === 'viewer' ? '观众' : '未知'}
                        </div>
                    </div>
                    <div className={styles.statusRight}>
                        {useCloud && <NetworkStatus />}
                    </div>
                    <InviteModal workId={params.workId} isOpen={isModalOpen} closeFn={() => setIsModalOpen(false)} />
                    <RoleModal 
                        isOpen={isRoleModalOpen} 
                        closeFn={() => setIsRoleModalOpen(false)}
                        role={role}
                        onInviteClick={() => {
                            if (handleOpenInvite()) {
                                setIsRoleModalOpen(false)
                            }
                        }}
                    />
                </div>
                <div className={classNames(styles.container)}>
                    <div className={classNames(styles.tiptap, styles.editor, mode !== 'edgeless' && styles.active)}>
                        <Editor localOnly={localOnly} />
                    </div>
                    {
                        hasTldrawInitialized &&
                        <div className={classNames(styles.tldraw, styles.editor, mode === 'edgeless' && styles.active)}>
                            <DrawEditor localOnly={localOnly} />
                        </div>
                    }
                </div>
            </div>
    )
}