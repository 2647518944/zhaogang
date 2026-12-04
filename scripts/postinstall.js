const { spawnSync } = require('node:child_process');
const { existsSync } = require('node:fs');
const { delimiter, join } = require('node:path');

if (
  process.env.CI ||
  process.env.WORKERS_CI ||
  process.env.SKIP_FULLSTACK_POSTINSTALL === 'true'
) {
  process.exit(0);
}

const isWindows = process.platform === 'win32';
const command = isWindows ? 'fullstack-cli.cmd' : 'fullstack-cli';

// cmd.exe returns an exit code for missing commands instead of a spawn ENOENT.
const searchPaths = [process.cwd(), ...(process.env.PATH ?? '').split(delimiter)];
const missingOnWindows =
  isWindows &&
  !searchPaths.some((directory) =>
    existsSync(join(directory.replace(/^"|"$/g, ''), command)),
  );
const result = missingOnWindows
  ? null
  : spawnSync(command, ['action-plugin', 'init'], {
      stdio: 'inherit',
      shell: isWindows,
    });

if (!result || result.error?.code === 'ENOENT') {
  console.log(
    'fullstack-cli not found; skipping legacy Lark plugin initialization.',
  );
  process.exit(0);
}

process.exit(result.status ?? 0);
