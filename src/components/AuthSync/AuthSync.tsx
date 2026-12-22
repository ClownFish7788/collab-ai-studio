'use client'

import { useUserStore } from "@/app/store/useUserStore"
import { deriveUserSyncAction, type RawSessionUser } from "@/utils/auth/authFlow"
import { useSession } from "next-auth/react"
import { useEffect } from "react"

// 同步 NextAuth 会话状态到全局用户状态，loading 阶段保持静默避免闪烁
export const AuthSync = () => {
    const session = useSession()
    const setUser = useUserStore(state => state.setUserInformation)
    const setIsLogin = useUserStore(state => state.setIsLogin)
    const resetUser = useUserStore(state => state.resetUser)

    useEffect(() => {
        const action = deriveUserSyncAction(
            session.status,
            session.data?.user as RawSessionUser | undefined,
        )
        if (action.type === 'noop') return
        if (action.type === 'set') {
            setUser(action.user)
            setIsLogin(true)
            return
        }
        resetUser()
    }, [session.status, session.data?.user, setIsLogin, setUser, resetUser])

    return null
}
