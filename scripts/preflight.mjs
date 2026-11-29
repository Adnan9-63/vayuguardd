import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';

const ROOT = process.cwd();
const MAX_TRACKED_BYTES = 5 * 1024 * 1024;
const MAX_INITIAL_JS_GZIP_BYTES = 100 * 1024;
const SECRET_PATTERN = /(AIza[0-9A-Za-z_-]{20,}|GEMINI_API_KEY\s*[:=]\s*["'][^"']{12,}|sk-[0-9A-Za-z]{20,})/;

function fail(message) {
  process.stderr.write(`PREFLIGHT FAIL: ${message}\n`);
  process.exit(1);
}

function ok(message) {
  process.stdout.write(`PREFLIGHT OK: ${message}\n`);
}

function checkRequiredDocs() {
  for (const name of ['README.md', 'SECURITY.md', 'GEMINI.md', 'vercel.json', '.env.example', '.gitignore']) {
    if (!existsSync(resolve(ROOT, name))) {
      fail(`Missing required file: ${name}`);
    }
  }
  ok('Required documentation and config files present.');
}

function runGit(args) {
  const res = spawnSync('git', [...args], { cwd: ROOT, encoding: 'utf8', shell: false });
  if (res.status !== 0) {
    fail(`git ${args.join(' ')} failed: ${res.stderr.trim() || 'not a git repository'}`);
  }
  return res.stdout.trim();
}

function sumTrackedFilesBytes(files) {
  let totalBytes = 0;
  for (const rel of files) {
    if (/^\.env($|\.)/.test(rel) && rel !== '.env.example') {
      fail(`Sensitive env file tracked in git: ${rel}`);
    }
    const safePath = resolve(ROOT, rel);
    if (!safePath.startsWith(ROOT)) fail(`Unsafe git path: ${rel}`);
    totalBytes += statSync(safePath).size;
  }
  return totalBytes;
}

function checkGitInvariants() {
  const headBranch = runGit(['symbolic-ref', '--short', 'HEAD']);
  if (headBranch !== 'main') fail(`Expected HEAD branch 'main', found '${headBranch}'`);
  const branchesRaw = runGit(['branch', '--format=%(refname:short)']);
  const branches = branchesRaw ? branchesRaw.split(/\r?\n/).filter(Boolean) : [];
  if (branches.length > 1 || (branches.length === 1 && branches[0] !== 'main')) {
    fail(`Expected single 'main' branch, found: ${branches.join(', ')}`);
  }
  const files = runGit(['ls-files', '-z']).split('\0').filter(Boolean);
  if (files.length === 0) fail('No tracked git files found. Stage or commit tracked source files on main.');
  const totalBytes = sumTrackedFilesBytes(files);
  if (totalBytes >= MAX_TRACKED_BYTES) {
    fail(`Tracked git files exceed 5 MB limit: ${String(totalBytes)} bytes`);
  }
  ok(`Git branch 'main' verified with ${String(files.length)} tracked files (${String(Math.round(totalBytes / 1024))} KB < 5 MB).`);
}

function checkDistBundle() {
  const distDir = resolve(ROOT, 'dist');
  const assetsDir = resolve(ROOT, 'dist', 'assets');
  if (!existsSync(distDir) || !existsSync(assetsDir)) {
    fail('dist/assets directory missing. Run npm run build before preflight.');
  }
  const entries = readdirSync(assetsDir);
  let jsFiles = 0;
  for (const entry of entries) {
    if (!entry.endsWith('.js')) continue;
    jsFiles += 1;
    const content = readFileSync(resolve(assetsDir, entry), 'utf8');
    if (SECRET_PATTERN.test(content)) fail(`Potential leaked API key found in dist/assets/${entry}`);
    const gzBytes = gzipSync(content).byteLength;
    if (gzBytes >= MAX_INITIAL_JS_GZIP_BYTES) {
      fail(`JS bundle dist/assets/${entry} exceeds 100 KB gzip (${String(gzBytes)} bytes)`);
    }
    ok(`Bundle ${entry}: ${(gzBytes / 1024).toFixed(2)} KB gzip (< 100 KB), zero leaked secrets.`);
  }
  if (jsFiles === 0) fail('No JS bundle found in dist/assets.');
}

checkRequiredDocs();
checkGitInvariants();
checkDistBundle();
