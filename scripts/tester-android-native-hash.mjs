import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const nativeInputs = [
  /^(android|ios|modules|patches|plugins|config-plugins)\//,
  /^(app|babel|metro|react-native)\.config\./,
  /^(app\.json|eas\.json|package\.json|pnpm-lock\.yaml|pnpm-workspace\.yaml|\.npmrc)$/,
  /^assets\/images\/(torto-icon|splashscreen_logo)\./,
];

const tree = execFileSync('git', ['ls-tree', '-rz', 'HEAD'], {
  encoding: 'utf8',
  maxBuffer: 16 * 1024 * 1024,
});
const nativeEntries = tree.split('\0').filter((entry) => {
  const path = entry.slice(entry.indexOf('\t') + 1);
  return nativeInputs.some((input) => input.test(path));
});

if (nativeEntries.length === 0) {
  throw new Error('No committed Android build inputs found.');
}
console.log(createHash('sha256').update(nativeEntries.join('\0')).digest('hex'));
