import type { NextAuthOptions, Profile } from 'next-auth'
import GithubProvider, { type GithubProfile } from 'next-auth/providers/github'
import { PrismaAdapter } from '@auth/prisma-adapter'
import prisma from './prisma'
import {
  GITHUB_OAUTH_TIMEOUT_MS,
  createGithubHttpAgent,
  fetchGithubPrimaryEmail,
  withTransientRetry,
} from './githubOAuth'

// 共享配置放在普通模块；Next 路由只允许导出 HTTP 处理函数及框架支持的配置。
export const authOptions: NextAuthOptions = {
  adapter: PrismaAdapter(prisma),
  providers: [
    GithubProvider({
      clientId: process.env.AUTH_GITHUB_ID!,
      clientSecret: process.env.AUTH_GITHUB_SECRET!,
      issuer: 'https://github.com/login/oauth',
      // 短连接 TLS Agent + 15 秒超时，避免代理环境下长连接半关闭触发 ECONNRESET。
      httpOptions: {
        timeout: GITHUB_OAUTH_TIMEOUT_MS,
        agent: createGithubHttpAgent(),
      },
      authorization: { params: { scope: 'read:user user:email' } },
      token: {
        url: 'https://github.com/login/oauth/access_token',
        async request({ provider, params, checks, client }) {
          const tokens = await withTransientRetry(() =>
            client.oauthCallback(provider.callbackUrl, params, checks),
          )
          return { tokens }
        },
      },
      userinfo: {
        url: 'https://api.github.com/user',
        async request({ client, tokens }) {
          const accessToken = tokens.access_token
          if (!accessToken) {
            throw new Error('Missing GitHub access token')
          }

          const profile = await withTransientRetry(() =>
            client.userinfo<GithubProfile>(accessToken),
          )

          if (!profile.email) {
            const primaryEmail = await fetchGithubPrimaryEmail(accessToken)
            if (primaryEmail) {
              ;(profile as { email: string | null }).email = primaryEmail
            }
          }

          return profile as unknown as Profile
        },
      },
    }),
  ],
  pages: {
    signIn: '/workspace',
    error: '/workspace',
  },
  session: { strategy: 'jwt' },
  callbacks: {
    async jwt({ token, user }) {
      if (user) token.id = user.id
      return token
    },
    async session({ session, token }) {
      if (session.user) session.user.id = token.id as string
      return session
    },
  },
  debug: process.env.NODE_ENV === 'development',
}
