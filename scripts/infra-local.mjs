// Sobe PostgreSQL, Redis, SeaweedFS (S3) e Mailpit sem Docker, nas mesmas portas do docker-compose.yml.
// Alternativa para Windows sem virtualização: os binários ficam em .data/bin (ver README).
// Fica em primeiro plano; Ctrl+C para tudo.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import EmbeddedPostgres from 'embedded-postgres';

const root = path.resolve(import.meta.dirname, '..');
const data = path.join(root, '.data');
const bin = path.join(data, 'bin');
const find = (dir, name) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      const hit = find(p, name);
      if (hit) return hit;
    } else if (e.name === name) return p;
  }
  return null;
};

const children = [];
function run(name, args) {
  const exe = find(bin, `${name}.exe`);
  if (!exe) throw new Error(`${name}.exe não encontrado em .data/bin`);
  const child = spawn(exe, args, { stdio: 'ignore', cwd: path.dirname(exe) });
  child.on('exit', (code) => !stopping && console.error(`${name} parou (código ${code})`));
  children.push(child);
}

const pgDir = path.join(data, 'pg');
const pg = new EmbeddedPostgres({
  databaseDir: pgDir, user: 'aprova', password: 'aprova', port: 5434, persistent: true, onLog: () => {},
  initdbFlags: ['--encoding=UTF8', '--locale=C'],
});
let stopping = false;
if (!fs.existsSync(path.join(pgDir, 'PG_VERSION'))) await pg.initialise();
await pg.start();
for (const name of ['aprova', 'aprova_test']) await pg.createDatabase(name).catch(() => {});

run('redis-server', ['--port', '6380', '--bind', '127.0.0.1', '--save', '', '--appendonly', 'no', '--maxmemory-policy', 'noeviction']);
const s3 = path.join(data, 's3');
fs.mkdirSync(s3, { recursive: true });
run('weed', ['server', '-ip=127.0.0.1', '-ip.bind=127.0.0.1', `-dir=${s3}`, '-master.volumeSizeLimitMB=256', '-volume.max=40', '-filer', '-s3', '-s3.port=8433', `-s3.config=${path.join(root, 'docker/s3.json')}`]);
run('mailpit', ['--smtp', '127.0.0.1:1125', '--listen', '127.0.0.1:8125']);
console.log('Infra pronta: postgres 5434, redis 6380, s3 8433, e-mails em http://localhost:8125');

async function stop() {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill();
  await pg.stop();
  process.exit(0);
}
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
