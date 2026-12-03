import { spawnSync } from 'node:child_process';

process.env.NEXT_BUILD_MODE = 'export';
process.env.NEXT_PUBLIC_BASE_PATH = process.env.NEXT_PUBLIC_BASE_PATH || '/shareauto';
const cmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const res = spawnSync(cmd, ['next', 'build'], {
  stdio: 'inherit',
  env: process.env,
  shell: true,
});
process.exit(res.status ?? 0);


