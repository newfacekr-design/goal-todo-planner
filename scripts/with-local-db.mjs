#!/usr/bin/env node
/**
 * MongoDB 를 따로 설치하지 않고 개발/테스트할 때 쓰는 실행기.
 * mongodb-memory-server 로 mongod 를 띄우고 MONGODB_URI 를 넣어 next 를 실행한다.
 *
 *   node scripts/with-local-db.mjs dev              # 데이터는 .data/db 에 보존
 *   node scripts/with-local-db.mjs --ephemeral dev  # 끄면 사라지는 DB (e2e 용)
 *
 * 이미 MONGODB_URI 가 있으면 그것을 그대로 쓴다.
 */
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { MongoMemoryServer } from 'mongodb-memory-server';

const args = process.argv.slice(2);
const ephemeral = args[0] === '--ephemeral';
const nextArgs = ephemeral ? args.slice(1) : args;

let mongo;
const env = { ...process.env };
if (!env.MONGODB_URI) {
  if (ephemeral) {
    mongo = await MongoMemoryServer.create();
  } else {
    mkdirSync('.data/db', { recursive: true });
    mongo = await MongoMemoryServer.create({ instance: { dbPath: '.data/db', storageEngine: 'wiredTiger' } });
  }
  env.MONGODB_URI = mongo.getUri();
  console.log(`[local-db] MongoDB ${ephemeral ? '(임시)' : '(.data/db)'} → ${env.MONGODB_URI}`);
}

const nextBin = createRequire(import.meta.url).resolve('next/dist/bin/next');
const child = spawn(process.execPath, [nextBin, ...nextArgs], { stdio: 'inherit', env });

const stop = async (code) => {
  await mongo?.stop({ doCleanup: ephemeral });
  process.exit(code ?? 0);
};
child.on('exit', (code) => void stop(code));
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => child.kill(sig));
