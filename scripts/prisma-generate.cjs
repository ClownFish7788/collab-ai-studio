const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const VALID_TARGETS = new Set(['sqlite', 'postgres']);

/**
 * 解析 .env 文件文本为键值对（用于未注入环境时的本地兜底）。
 */
function parseDotEnv(content) {
  const result = {};
  if (typeof content !== 'string' || !content) return result;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const line = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    if (!key) continue;

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      const quote = value[0];
      value = value.slice(1, -1);
      if (quote === '"') {
        value = value
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\t/g, '\t')
          .replace(/\\"/g, '"')
          .replace(/\\\\/g, '\\');
      }
    } else {
      const commentIndex = value.search(/\s+#/);
      if (commentIndex !== -1) {
        value = value.slice(0, commentIndex).trim();
      }
    }

    result[key] = value;
  }

  return result;
}

/**
 * 根据命令行参数与环境变量解析目标 Prisma schema 类型。
 */
function resolvePrismaTarget(env = process.env, argv = []) {
  const cliArg = Array.isArray(argv) && typeof argv[0] === 'string' ? argv[0].trim() : '';
  const envTarget = typeof env?.PRISMA_TARGET === 'string' ? env.PRISMA_TARGET.trim() : '';
  const explicit = cliArg || envTarget;

  if (explicit) {
    const normalized = explicit.toLowerCase() === 'postgresql' ? 'postgres' : explicit.toLowerCase();
    if (!VALID_TARGETS.has(normalized)) {
      throw new Error(`Invalid Prisma target "${explicit}". Expected "sqlite" or "postgres".`);
    }
    return normalized;
  }

  const postgresUrl = typeof env?.POSTGRES_PRISMA_URL === 'string' ? env.POSTGRES_PRISMA_URL.trim() : '';
  const vercel = typeof env?.VERCEL === 'string' ? env.VERCEL.trim() : '';
  if (postgresUrl || (vercel && vercel !== '0')) {
    return 'postgres';
  }

  return 'sqlite';
}

function expectedActiveProvider(target) {
  if (target === 'postgres') return 'postgresql';
  if (target === 'sqlite') return 'sqlite';
  throw new Error(`Unsupported Prisma target "${target}".`);
}

function normalizeSchemaForCompare(text) {
  return text
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n+/g, '\n')
    .trim();
}

/**
 * 判断现有生成的 Prisma Client 是否已与目标 schema 和 provider 一致。
 */
function shouldSkipGenerate({
  target,
  targetSchemaText,
  generatedSchemaText,
  generatedIndexText,
  hasEngineFile = true,
}) {
  if (!hasEngineFile) return false;
  if (typeof targetSchemaText !== 'string' || !targetSchemaText.trim()) return false;
  if (typeof generatedSchemaText !== 'string' || !generatedSchemaText) return false;
  if (
    generatedSchemaText !== targetSchemaText &&
    normalizeSchemaForCompare(generatedSchemaText) !== normalizeSchemaForCompare(targetSchemaText)
  ) {
    return false;
  }

  const providerMarker = '"activeProvider": "' + expectedActiveProvider(target) + '"';
  return typeof generatedIndexText === 'string' && generatedIndexText.includes(providerMarker);
}

/**
 * 清理 Windows 下因文件占用残留的 query_engine*.tmp* 临时文件。
 */
function cleanStaleEngineTemps(clientDir) {
  if (!clientDir || !fs.existsSync(clientDir)) return 0;

  let removed = 0;
  let entries = [];
  try {
    entries = fs.readdirSync(clientDir, { withFileTypes: true });
  } catch {
    return 0;
  }

  for (const entry of entries) {
    if (!entry.isFile() && !entry.isSymbolicLink()) continue;
    if (!/^query_engine.*\.tmp\d+$/.test(entry.name)) continue;
    try {
      fs.unlinkSync(path.join(clientDir, entry.name));
      removed += 1;
    } catch {
      // 忽略 EPERM / EBUSY 等被开发服务器占用的临时文件
    }
  }

  return removed;
}

function hasNativeEngineFile(clientDir, platform = process.platform) {
  if (!clientDir || !fs.existsSync(clientDir)) return false;

  if (platform === 'win32') {
    return fs.existsSync(path.join(clientDir, 'query_engine-windows.dll.node'));
  }

  let entries = [];
  try {
    entries = fs.readdirSync(clientDir);
  } catch {
    return false;
  }

  return entries.some(
    (name) =>
      !/\.tmp\d+$/.test(name) &&
      (/^libquery_engine/.test(name) || (/^query_engine/.test(name) && !name.startsWith('query_engine_bg.'))),
  );
}

function readTextIfExists(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return '';
  }
}

function buildMergedEnv(baseEnv = process.env, rootDir = path.join(__dirname, '..')) {
  const dotEnvPath = path.join(rootDir, '.env');
  const dotEnvVars = parseDotEnv(readTextIfExists(dotEnvPath));
  const merged = { ...baseEnv };
  for (const [key, value] of Object.entries(dotEnvVars)) {
    if (!Object.prototype.hasOwnProperty.call(merged, key)) {
      merged[key] = value;
    }
  }
  return merged;
}

function runPrismaGenerate({
  env = process.env,
  argv = process.argv.slice(2),
  rootDir = path.join(__dirname, '..'),
} = {}) {
  const mergedEnv = buildMergedEnv(env, rootDir);
  const target = resolvePrismaTarget(mergedEnv, argv);
  const clientDir = path.join(rootDir, 'node_modules', '.prisma', 'client');

  cleanStaleEngineTemps(clientDir);

  const schemaRelPath = path.posix.join('prisma', target, 'schema.prisma');
  const targetSchemaText = readTextIfExists(path.join(rootDir, 'prisma', target, 'schema.prisma'));
  const generatedSchemaText = readTextIfExists(path.join(clientDir, 'schema.prisma'));
  const generatedIndexText = readTextIfExists(path.join(clientDir, 'index.js'));
  const hasEngineFile = hasNativeEngineFile(clientDir);

  if (
    shouldSkipGenerate({
      target,
      targetSchemaText,
      generatedSchemaText,
      generatedIndexText,
      hasEngineFile,
    })
  ) {
    console.log(`[prisma-generate] ${target} client is already up to date`);
    return 0;
  }

  const localPrismaBin = path.join(
    rootDir,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'prisma.cmd' : 'prisma',
  );
  const command = fs.existsSync(localPrismaBin) ? localPrismaBin : 'npx';
  const args =
    command === 'npx'
      ? ['prisma', 'generate', '--schema', schemaRelPath]
      : ['generate', '--schema', schemaRelPath];

  const result = spawnSync(command, args, {
    cwd: rootDir,
    env: mergedEnv,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });

  if (result.error) {
    console.error('[prisma-generate] Failed to spawn prisma generate:', result.error.message);
    return 1;
  }

  return typeof result.status === 'number' ? result.status : 1;
}

module.exports = {
  resolvePrismaTarget,
  expectedActiveProvider,
  shouldSkipGenerate,
  cleanStaleEngineTemps,
  parseDotEnv,
  runPrismaGenerate,
};

if (require.main === module) {
  let exitCode = 0;
  try {
    exitCode = runPrismaGenerate();
  } catch (error) {
    console.error('[prisma-generate]', error instanceof Error ? error.message : String(error));
    exitCode = 1;
  }
  if (exitCode !== 0) {
    process.exit(exitCode);
  }
}
