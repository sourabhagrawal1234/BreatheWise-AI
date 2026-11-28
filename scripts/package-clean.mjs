import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outputZip = path.resolve(rootDir, 'BreatheWise-AI-clean-source.zip');

const EXCLUDED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.cache',
  'logs',
  '.vscode',
  '.idea',
  'tmp',
]);

function shouldInclude(srcPath) {
  const rel = path.relative(rootDir, srcPath);
  if (!rel) return true;

  const segments = rel.split(path.sep);
  const base = path.basename(srcPath);

  for (const seg of segments) {
    if (EXCLUDED_DIRS.has(seg)) return false;
  }

  // Exclude actual .env secrets while preserving *.env.example templates
  if ((base === '.env' || base.startsWith('.env.')) && !base.endsWith('.example')) {
    return false;
  }

  // Exclude logs, temporary files, local DB files, and archives
  if (
    base.endsWith('.log') ||
    base.endsWith('.zip') ||
    base.endsWith('.tar.gz') ||
    base.endsWith('.sqlite') ||
    base.endsWith('.db') ||
    base === '.DS_Store' ||
    base === 'Thumbs.db'
  ) {
    return false;
  }

  // Exclude uploaded runtime files except .gitkeep
  if (
    segments[0] === 'backend' &&
    segments[1] === 'uploads' &&
    segments.length > 2 &&
    base !== '.gitkeep'
  ) {
    return false;
  }

  return true;
}

function collectFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (!shouldInclude(fullPath)) continue;
    if (entry.isDirectory()) {
      collectFiles(fullPath, out);
    } else if (entry.isFile()) {
      out.push(fullPath);
    }
  }
  return out;
}

function main() {
  const stageParent = fs.mkdtempSync(path.join(os.tmpdir(), 'breathewise-pkg-'));
  const stageDir = path.join(stageParent, 'BreatheWise-AI');
  fs.mkdirSync(stageDir, { recursive: true });

  const files = collectFiles(rootDir);
  for (const file of files) {
    const rel = path.relative(rootDir, file);
    const dest = path.join(stageDir, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(file, dest);
  }

  if (fs.existsSync(outputZip)) {
    fs.unlinkSync(outputZip);
  }

  try {
    if (process.platform === 'win32') {
      execFileSync('powershell', [
        '-NoProfile',
        '-Command',
        `Add-Type -AssemblyName System.IO.Compression.FileSystem; [System.IO.Compression.ZipFile]::CreateFromDirectory('${stageDir}', '${outputZip}', [System.IO.Compression.CompressionLevel]::Optimal, $true)`,
      ]);
    } else {
      execFileSync('zip', ['-r', outputZip, 'BreatheWise-AI'], { cwd: stageParent });
    }
  } finally {
    fs.rmSync(stageParent, { recursive: true, force: true });
  }

  const stat = fs.statSync(outputZip);
  console.log(`[Package] Created clean archive: ${outputZip}`);
  console.log(`[Package] Files packaged: ${files.length} | Archive size: ${(stat.size / 1024).toFixed(1)} KB`);
}

main();
