import { PrismaClient } from '@prisma/client'
import 'server-only'
import { assertPrismaEnvReady } from './prismaEnvCheck'

const globalForPrisma = global as unknown as { prisma?: PrismaClient }

const isDev = process.env.NODE_ENV === 'development'

function getActiveProvider(client: PrismaClient): string | undefined {
  return (client as unknown as { _activeProvider?: string })._activeProvider
}

// 实例化或复用前先校验 provider 与环境变量匹配，防止缓存不可用实例
function createPrismaClient(): PrismaClient {
  if (globalForPrisma.prisma) {
    try {
      assertPrismaEnvReady(getActiveProvider(globalForPrisma.prisma))
      return globalForPrisma.prisma
    } catch (error) {
      globalForPrisma.prisma = undefined
      throw error
    }
  }

  const client = new PrismaClient({
    log: isDev ? ['query', 'info', 'warn', 'error'] : ['error'], // 可选：在控制台打印生成的 SQL 语句，方便调试
  })
  assertPrismaEnvReady(getActiveProvider(client))
  if (isDev) globalForPrisma.prisma = client
  return client
}

const prisma = createPrismaClient()

export default prisma