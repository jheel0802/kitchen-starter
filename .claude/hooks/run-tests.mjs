// run-tests: runs every test after each change and tells Claude how many fail.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';

const input = JSON.parse(readFileSync(0, 'utf8'));
const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const result = spawnSync(process.execPath, ['--test', '--test-reporter=tap'], { cwd: projectDir, encoding: 'utf8' });

if (result.status !== 0) {
  const count = (name) => {
    const match = result.stdout.match(new RegExp(`^# ${name} (\\d+)`, 'm'));
    return match ? Number(match[1]) : null;
  };
  const total = count('tests');
  const failed = count('fail');
  const summary = failed !== null && total !== null
    ? `${failed} of ${total} tests fail after this change.`
    : 'the tests did not run cleanly after this change.';
  console.error(`run-tests: ${summary} Tests for features you have not built yet are expected to fail. Run npm test to see which ones.`);
  process.exit(2);
}
