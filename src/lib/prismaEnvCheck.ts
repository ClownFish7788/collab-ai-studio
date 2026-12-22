/**
 * 校验当前生成的 Prisma Client provider 与运行期环境变量是否匹配。
 */
export function assertPrismaEnvReady(
  activeProvider: string | null | undefined,
  env: Record<string, string | undefined> = process.env,
): void {
  if (activeProvider === 'postgresql' && !env.POSTGRES_PRISMA_URL?.trim()) {
    throw new Error(
      '当前 Prisma Client 为 PostgreSQL 模式，但缺少环境变量 POSTGRES_PRISMA_URL。请配置 POSTGRES_PRISMA_URL，或在本地开发时运行 npm run prisma:generate:sqlite 切换为 SQLite 客户端。',
    );
  }

  if (activeProvider === 'sqlite' && !env.DATABASE_URL?.trim()) {
    throw new Error(
      '当前 Prisma Client 为 SQLite 模式，但缺少环境变量 DATABASE_URL。请在 .env 中配置 DATABASE_URL。',
    );
  }
}
