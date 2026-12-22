'use client'

import { useState } from "react"
import Link from "next/link"
import styles from './NavigationBar.module.scss'
import classNames from "classnames"
import { Search, FileText, Settings, House, Layers, LogIn } from 'lucide-react'
import Expansion from "../Expansion/Expansion"
import useStyleStore from "@/app/store/useStyleStore"
import { useUserStore } from "@/app/store/useUserStore"
import SearchModal from "../Modal/SearchModal/SearchModal"
import NavigationItem from "../NavigationItem/NavigationItem"
import SettingModal from "../Modal/SettingModal/SettingModal"
import LoginModal from "../Modal/LoginModal/LoginModal"

export interface Navigation {
    title: string
    href: string | undefined
    svg: React.ReactNode
}

const navigationList: Navigation[] = [
    {title: '工作区首页', href: '/workspace', svg: <House size={18} aria-hidden />},
    {title: '搜索文档', href: undefined, svg: <Search size={18} aria-hidden />},
    {title: '全部文档', href: '/workspace/all', svg: <FileText size={18} aria-hidden />},
    {title: '设置', href: undefined, svg: <Settings size={18} aria-hidden />}
]

const ModalType = [null, 'SEARCH', null, 'SETTINGS'] as const

const NavigationBar = () => {
    const toggleLeftBarOpen = useStyleStore(state => state.toggleLeftBarOpen)
    const toggleModalOpen = useStyleStore(state => state.toggleModalOpen)
    const { settingModalOpen, searchModalOpen } = useStyleStore(state => state)
    const isLogin = useUserStore(state => state.isLogin)
    const name = useUserStore(state => state.name)
    const [loginModalOpen, setLoginModalOpen] = useState(false)

    const closeMobileNavigation = () => {
        if (window.matchMedia('(max-width: 760px)').matches) {
            useStyleStore.setState({ leftBarOpen: false })
        }
    }

    const handleAccountClick = () => {
        if (isLogin) {
            toggleModalOpen('SETTINGS')
        } else {
            setLoginModalOpen(true)
        }
        closeMobileNavigation()
    }

    const avatarText = (name.trim() || '用户').slice(0, 2)

    return (
        <div className={classNames(styles.container)}>
            <div className={styles.brandRow}>
                <Link href="/workspace" className={styles.brand} onClick={closeMobileNavigation}>
                    <Layers size={24} aria-hidden /><span>CollabAI <small>Studio</small></span>
                </Link>
                <Expansion closeFn={toggleLeftBarOpen} />
            </div>
            <p className={styles.caption}>工作区</p>
            <nav aria-label="工作区导航" className={classNames(styles.navigationContainer)}>
                {
                    navigationList.map((item, i) => <NavigationItem 
                        title={item.title} 
                        svg={item.svg} 
                        href={item.href}
                        handleClick={() => {
                            toggleModalOpen(ModalType[i])
                            closeMobileNavigation()
                        }}
                        key={i}
                    />)
                }
            </nav>
            <div className={styles.footer}>
                <button
                    type="button"
                    className={styles.accountCard}
                    onClick={handleAccountClick}
                    aria-label={isLogin ? `已登录账号 ${name || '已登录用户'}，打开设置` : '未登录账号，点击登录云端'}
                >
                    <span
                        className={classNames(
                            styles.avatarBadge,
                            !isLogin && styles.avatarBadgeGuest,
                        )}
                        aria-hidden
                    >
                        {isLogin ? avatarText : <LogIn size={15} />}
                    </span>
                    <span className={styles.accountMeta}>
                        <span className={styles.accountName}>
                            {isLogin ? (name || '已登录用户') : '未登录账号'}
                        </span>
                        <span className={styles.accountStatus}>
                            <span
                                className={classNames(
                                    styles.statusDot,
                                    isLogin && styles.statusDotOnline,
                                )}
                                aria-hidden
                            />
                            <span>{isLogin ? '云端已连接' : '点击登录云端'}</span>
                        </span>
                    </span>
                </button>
                <span className={styles.footerTagline}>文字与画布，让想法一起生长。</span>
            </div>
            <SearchModal open={searchModalOpen} closeFn={() => toggleModalOpen(null)} />
            <SettingModal open={settingModalOpen} closeFn={() => toggleModalOpen(null)} />
            <LoginModal isOpen={loginModalOpen} closeFn={() => setLoginModalOpen(false)} />
        </div>
    )
}

export default NavigationBar
