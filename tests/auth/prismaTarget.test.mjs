import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { assertPrismaEnvReady } from '../../src/lib/prismaEnvCheck.ts';

const require = createRequire(import.meta.url);
const {
  resolvePrismaTarget,
  expectedActiveProvider,
  shouldSkipGenerate,
  cleanStaleEngineTemps,
  parseDotEnv,
} = require('../../scripts/prisma-generate.cjs');

test('resolvePrismaTarget defaults to sqlite in local env', () => {
  assert.equal(resolvePrismaTarget({}), 'sqlite');
  assert.equal(resolvePrismaTarget({ DATABASE_URL: 'file:../../dev.db', VERCEL: '0' }), 'sqlite');
});

test('resolvePrismaTarget selects postgres when POSTGRES_PRISMA_URL or VERCEL is set', () => {
  assert.equal(
    resolvePrismaTarget({ POSTGRES_PRISMA_URL: 'postgres://user:pass@localhost:5432/db' }),
    'postgres',
  );
  assert.equal(resolvePrismaTarget({ VERCEL: '1' }), 'postgres');
});

test('resolvePrismaTarget honors explicit PRISMA_TARGET and CLI arg overrides', () => {
  assert.equal(resolvePrismaTarget({ PRISMA_TARGET: 'sqlite', VERCEL: '1' }), 'sqlite');
  assert.equal(resolvePrismaTarget({ PRISMA_TARGET: '  PostgreSQL ' }), 'postgres');
  assert.equal(
    resolvePrismaTarget({ PRISMA_TARGET: 'postgres', VERCEL: '1' }, ['sqlite']),
    'sqlite',
  );
  assert.equal(resolvePrismaTarget({}, ['POSTGRES']), 'postgres');
});

test('resolvePrismaTarget throws on invalid explicit target', () => {
  assert.throws(() => resolvePrismaTarget({ PRISMA_TARGET: 'mysql' }), /Invalid Prisma target/);
  assert.throws(() => resolvePrismaTarget({}, ['oracle']), /Invalid Prisma target/);
});

test('expectedActiveProvider maps targets to Prisma activeProvider values', () => {
  assert.equal(expectedActiveProvider('sqlite'), 'sqlite');
  assert.equal(expectedActiveProvider('postgres'), 'postgresql');
});

test('shouldSkipGenerate skips only when schema, activeProvider, and engine all match', () => {
  const baseSchema = 'datasource db {\n  provider = "sqlite"\n}\nmodel User {\n  id String @id\n}\n';
  const baseIndex = 'config.activeProvider = {"activeProvider": "sqlite"};';

  assert.equal(
    shouldSkipGenerate({
      target: 'sqlite',
      targetSchemaText: baseSchema,
      generatedSchemaText: baseSchema,
      generatedIndexText: baseIndex,
      hasEngineFile: true,
    }),
    true,
  );

  assert.equal(
    shouldSkipGenerate({
      target: 'sqlite',
      targetSchemaText: baseSchema,
      generatedSchemaText: `${baseSchema}model Extra { id String @id }\n`,
      generatedIndexText: baseIndex,
      hasEngineFile: true,
    }),
    false,
  );

  assert.equal(
    shouldSkipGenerate({
      target: 'postgres',
      targetSchemaText: baseSchema,
      generatedSchemaText: baseSchema,
      generatedIndexText: baseIndex,
      hasEngineFile: true,
    }),
    false,
  );

  assert.equal(
    shouldSkipGenerate({
      target: 'sqlite',
      targetSchemaText: baseSchema,
      generatedSchemaText: baseSchema,
      generatedIndexText: baseIndex,
      hasEngineFile: false,
    }),
    false,
  );

  assert.equal(
    shouldSkipGenerate({
      target: 'sqlite',
      targetSchemaText: '',
      generatedSchemaText: '',
      generatedIndexText: baseIndex,
      hasEngineFile: true,
    }),
    false,
  );
});

test('cleanStaleEngineTemps removes only query_engine*.tmp<digits> files', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prisma-client-test-'));
  try {
    const staleTmp1 = path.join(tempDir, 'query_engine-windows.dll.node.tmp12345');
    const staleTmp2 = path.join(tempDir, 'query_engine-debian.tmp99');
    const engineFile = path.join(tempDir, 'query_engine-windows.dll.node');
    const indexFile = path.join(tempDir, 'index.js');

    fs.writeFileSync(staleTmp1, 'tmp1');
    fs.writeFileSync(staleTmp2, 'tmp2');
    fs.writeFileSync(engineFile, 'engine');
    fs.writeFileSync(indexFile, 'index');

    const removed = cleanStaleEngineTemps(tempDir);
    assert.equal(removed, 2);
    assert.equal(fs.existsSync(staleTmp1), false);
    assert.equal(fs.existsSync(staleTmp2), false);
    assert.equal(fs.existsSync(engineFile), true);
    assert.equal(fs.existsSync(indexFile), true);
    assert.equal(cleanStaleEngineTemps(path.join(tempDir, 'missing')), 0);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});

test('parseDotEnv parses quoted, exported, and commented lines', () => {
  const parsed = parseDotEnv(
    [
      '# comment',
      'DATABASE_URL="file:../../dev.db"',
      "export POSTGRES_PRISMA_URL='postgres://host/db?sslmode=require'",
      'PLAIN=abc # inline comment',
    ].join('\n'),
  );
  assert.deepEqual(parsed, {
    DATABASE_URL: 'file:../../dev.db',
    POSTGRES_PRISMA_URL: 'postgres://host/db?sslmode=require',
    PLAIN: 'abc',
  });
});

test('assertPrismaEnvReady validates activeProvider against env vars', () => {
  assert.doesNotThrow(() => assertPrismaEnvReady('sqlite', { DATABASE_URL: 'file:../../dev.db' }));
  assert.doesNotThrow(() =>
    assertPrismaEnvReady('postgresql', { POSTGRES_PRISMA_URL: 'postgres://localhost/db' }),
  );
  assert.doesNotThrow(() => assertPrismaEnvReady(undefined, {}));

  assert.throws(
    () => assertPrismaEnvReady('postgresql', { DATABASE_URL: 'file:../../dev.db' }),
    /POSTGRES_PRISMA_URL/,
  );
  assert.throws(
    () => assertPrismaEnvReady('postgresql', { POSTGRES_PRISMA_URL: '   ' }),
    /npm run prisma:generate:sqlite/,
  );
  assert.throws(() => assertPrismaEnvReady('sqlite', {}), /DATABASE_URL/);
});
