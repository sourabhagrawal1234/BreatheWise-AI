import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

console.log('====================================================');
console.log('  Starting BreatheWise AI (Backend + Frontend)...');
console.log('  Frontend URL : http://localhost:5173');
console.log('  Backend API  : http://localhost:5000/api/health');
console.log('====================================================\n');

const backend = spawn(process.execPath, ['--watch', 'server.js'], {
  cwd: path.join(rootDir, 'backend'),
  stdio: 'inherit',
});

const viteCli = path.join(rootDir, 'frontend', 'node_modules', 'vite', 'bin', 'vite.js');
const frontend = spawn(process.execPath, [viteCli], {
  cwd: path.join(rootDir, 'frontend'),
  stdio: 'inherit',
});

function shutdown(signal) {
  console.log(`\n[Dev] Received ${signal}. Shutting down servers...`);
  if (!backend.killed) backend.kill();
  if (!frontend.killed) frontend.kill();
  process.exit(0);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

backend.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`[Dev] Backend exited with code ${code}`);
    if (!frontend.killed) frontend.kill();
    process.exit(code);
  }
});

frontend.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`[Dev] Frontend exited with code ${code}`);
    if (!backend.killed) backend.kill();
    process.exit(code);
  }
});
