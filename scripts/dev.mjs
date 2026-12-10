import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const services = [
  {
    name: 'CORE',
    cwd: path.join(rootDir, 'backend'),
    color: '\x1b[36m',
  },
  {
    name: 'NOVA',
    cwd: path.join(rootDir, 'frontend'),
    color: '\x1b[35m',
  },
];

const resetColor = '\x1b[0m';
const children = [];
let shuttingDown = false;

function prefixStream(stream, label, color, target) {
  let buffer = '';
  stream.on('data', (chunk) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      target.write(`${color}[${label}]${resetColor} ${line}\n`);
    }
  });
  stream.on('end', () => {
    if (buffer) {
      target.write(`${color}[${label}]${resetColor} ${buffer}\n`);
    }
  });
}

function createCleanEnv() {
  const env = { ...process.env };
  for (const key of [
    'npm_config_argv',
    'npm_config_version_commit_hooks',
    'npm_config_version_git_message',
    'npm_config_version_git_tag',
    'npm_config_version_tag_prefix',
  ]) {
    delete env[key];
  }
  return env;
}

function shutdown(exitCode = 0) {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.pid || child.killed) continue;
    if (process.platform === 'win32') {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } else {
      child.kill('SIGTERM');
    }
  }

  setTimeout(() => {
    process.exit(exitCode);
  }, 150).unref();
}

const cleanEnv = createCleanEnv();

for (const svc of services) {
  const child = spawn('npm', ['run', 'dev'], {
    cwd: svc.cwd,
    env: cleanEnv,
    shell: true,
    stdio: ['inherit', 'pipe', 'pipe'],
  });

  prefixStream(child.stdout, svc.name, svc.color, process.stdout);
  prefixStream(child.stderr, svc.name, svc.color, process.stderr);

  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.error(`\n[${svc.name}] exited with code ${code ?? 0}`);
      shutdown(code ?? 1);
    }
  });

  children.push(child);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
