import mongoose from 'mongoose';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { env } from './env.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let memoryServer = null;
let listenersAttached = false;

/**
 * Redact credentials from a MongoDB URI before logging.
 */
export function redactMongoUri(uri) {
  try {
    const parsed = new URL(uri);
    const dbName = parsed.pathname && parsed.pathname !== '/' ? parsed.pathname : '';
    return `${parsed.protocol}//${parsed.host}${dbName}`;
  } catch {
    return '[configured-mongodb-uri]';
  }
}

function isBinaryCompatibleWithPlatform(binaryPath) {
  if (!binaryPath || !fs.existsSync(binaryPath)) {
    return false;
  }
  const lower = binaryPath.toLowerCase();
  if (process.platform === 'win32') {
    return lower.endsWith('.exe');
  }
  return !lower.endsWith('.exe');
}

function hasCachedMongodBinary(dirPath) {
  if (!dirPath || !fs.existsSync(dirPath)) return false;
  try {
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dirPath, entry.name);
      if (entry.isDirectory() && hasCachedMongodBinary(full)) return true;
      if (entry.isFile() && /^mongod(\.exe)?$/i.test(entry.name)) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function detectLocalSystemMongod() {
  if (process.platform === 'win32') {
    const baseDir = 'C:\\Program Files\\MongoDB\\Server';
    if (fs.existsSync(baseDir)) {
      const versions = fs.readdirSync(baseDir).sort().reverse();
      for (const ver of versions) {
        const candidate = path.join(baseDir, ver, 'bin', 'mongod.exe');
        if (isBinaryCompatibleWithPlatform(candidate)) {
          return candidate;
        }
      }
    }
  }
  return '';
}

export async function startMemoryMongoServer() {
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const cachedDir = path.resolve(__dirname, '../node_modules/.cache/mongodb-memory-server');
  const binaryOptions = {
    downloadDir: cachedDir,
  };

  if (env.mongomsVersion) {
    binaryOptions.version = env.mongomsVersion;
  }

  if (env.mongomsSystemBinary) {
    if (!isBinaryCompatibleWithPlatform(env.mongomsSystemBinary)) {
      throw new Error(
        `Configured MONGOMS_SYSTEM_BINARY ("${env.mongomsSystemBinary}") does not exist or is incompatible with platform "${process.platform}".`
      );
    }
    binaryOptions.systemBinary = env.mongomsSystemBinary;
  } else if (!hasCachedMongodBinary(cachedDir)) {
    const localBinary = detectLocalSystemMongod();
    if (localBinary) {
      binaryOptions.systemBinary = localBinary;
    }
  }

  try {
    return await MongoMemoryServer.create({
      binary: binaryOptions,
      instance: { launchTimeout: 30000 },
    });
  } catch (err) {
    throw new Error(
      `Failed to initialize MongoMemoryServer on ${process.platform}/${process.arch}: ${err.message}. ` +
        'Set MONGOMS_VERSION or a platform-compatible MONGOMS_SYSTEM_BINARY if offline.'
    );
  }
}

function attachConnectionListeners() {
  if (listenersAttached) return;
  listenersAttached = true;

  mongoose.connection.on('error', (err) => {
    console.error('[DB] MongoDB connection error:', err.message);
  });

  mongoose.connection.on('disconnected', () => {
    console.warn('[DB] MongoDB disconnected.');
  });

  mongoose.connection.on('reconnected', () => {
    console.log('[DB] MongoDB reconnected cleanly.');
  });
}

export async function connectDatabase(uriOverride) {
  let uri = uriOverride || env.mongodbUri;

  if (!uri && env.nodeEnv === 'production') {
    throw new Error('MONGODB_URI is required when NODE_ENV=production. Cannot fall back to memory database.');
  }

  if (!uri && env.nodeEnv === 'development' && env.useMemoryDb) {
    memoryServer = await startMemoryMongoServer();
    uri = memoryServer.getUri();
    console.log('[DB] Started explicit embedded dev MongoDB (USE_MEMORY_DB=true)');
  }

  if (!uri) {
    console.warn('[DB] MONGODB_URI is not configured. Database-backed routes are unavailable.');
    return false;
  }

  if (mongoose.connection.readyState === 1) {
    return true;
  }

  attachConnectionListeners();
  mongoose.set('strictQuery', true);

  try {
    await mongoose.connect(uri, {
      autoIndex: env.nodeEnv !== 'production',
      serverSelectionTimeoutMS: 10000,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      maxPoolSize: 20,
    });
    console.log(`[DB] Connected to MongoDB (${mongoose.connection.name} via ${redactMongoUri(uri)})`);
    return true;
  } catch (err) {
    console.error('[DB] Initial MongoDB connection failed:', err.message);
    if (env.nodeEnv === 'production') {
      throw err;
    }
    return false;
  }
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}

export function getDatabaseStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return states[mongoose.connection.readyState] || 'unknown';
}
