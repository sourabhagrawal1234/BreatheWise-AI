import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { env, getProviderConfigStatus } from './config/env.js';
import { getDatabaseStatus } from './config/db.js';
import { apiLimiter } from './middleware/rateLimiter.js';
import { maintenanceGuard, optionalAuth } from './middleware/auth.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { getCpcbProviderStatus } from './services/airQuality/cpcbAdapter.js';
import { getOpenAqProviderStatus } from './services/airQuality/openaqAdapter.js';
import { getGeminiStatus } from './services/ai/geminiService.js';
import {
  getRazorpayProviderStatus,
  getRazorpayPublicConfig,
} from './services/payment/razorpayService.js';

import authRoutes from './routes/authRoutes.js';
import airQualityRoutes from './routes/airQualityRoutes.js';
import assistantRoutes from './routes/assistantRoutes.js';
import userRoutes from './routes/userRoutes.js';
import paymentRoutes from './routes/paymentRoutes.js';
import staffRoutes from './routes/staffRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import publicRoutes from './routes/publicRoutes.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function buildProviderHealthReport() {
  const configured = getProviderConfigStatus();
  const cpcbStats = getCpcbProviderStatus();
  const openaqStats = getOpenAqProviderStatus();
  const geminiStats = getGeminiStatus();
  const razorpayStats = getRazorpayProviderStatus();
  const razorpayPublic = getRazorpayPublicConfig();

  return {
    cpcb: {
      configured: configured.cpcb,
      verifiedOperational: Boolean(cpcbStats.lastSuccessAt) && !cpcbStats.lastError,
      lastSuccessAt: cpcbStats.lastSuccessAt,
      lastError: cpcbStats.lastError || null,
    },
    openaq: {
      configured: configured.openaq,
      verifiedOperational: Boolean(openaqStats.lastSuccessAt) && !openaqStats.lastError,
      lastSuccessAt: openaqStats.lastSuccessAt,
      lastError: openaqStats.lastError || null,
    },
    openMeteo: {
      configured: configured.openMeteo,
      verifiedOperational: configured.openMeteo,
    },
    gemini: {
      configured: configured.gemini,
      verifiedOperational: Boolean(geminiStats.lastSuccessAt) && !geminiStats.lastError,
      model: geminiStats.lastModelUsed || geminiStats.configuredModel,
      lastError: geminiStats.lastError || null,
    },
    razorpay: {
      configured: configured.razorpay,
      mode: razorpayPublic.mode,
      liveEnabled: razorpayPublic.liveEnabled,
      testConfigured: razorpayPublic.testConfigured,
      liveConfigured: razorpayPublic.liveConfigured,
      webhookConfigured: configured.razorpayWebhook,
      subscriptionsEnabled: configured.razorpaySubscriptions,
      verifiedOperational: Boolean(razorpayStats.lastSuccessAt) && !razorpayStats.lastError,
      lastSuccessAt: razorpayStats.lastSuccessAt,
      lastError: razorpayStats.lastError || null,
    },
  };
}

function requireDatabaseReady(_req, res, next) {
  const dbStatus = getDatabaseStatus();
  if (dbStatus !== 'connected') {
    return res.status(503).json({
      success: false,
      error: {
        code: 'DATABASE_UNAVAILABLE',
        message: 'Service temporarily unavailable because the database is not connected.',
      },
    });
  }
  return next();
}

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", 'https://checkout.razorpay.com'],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
          imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://*.razorpay.com'],
          connectSrc: [
            "'self'",
            'https://api.razorpay.com',
            'https://lumberjack.razorpay.com',
            'https://*.tile.openstreetmap.org',
          ],
          frameSrc: ["'self'", 'https://api.razorpay.com', 'https://checkout.razorpay.com'],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
        },
      },
      crossOriginEmbedderPolicy: false,
    })
  );

  app.use(
    cors((req, callback) => {
      const origin = req.headers.origin;
      if (!origin || env.nodeEnv !== 'production') {
        return callback(null, { origin: true, credentials: true });
      }
      const allowed = env.clientUrl.split(',').map((u) => u.trim()).filter(Boolean);
      if (allowed.includes(origin)) {
        return callback(null, { origin: true, credentials: true });
      }
      // Permit single-origin deployments (e.g., Cloud Run serving frontend/dist from Express)
      const reqHost = req.get('x-forwarded-host') || req.get('host') || '';
      try {
        if (reqHost && new URL(origin).host === reqHost) {
          return callback(null, { origin: true, credentials: true });
        }
      } catch {
        // Invalid Origin URL falls through to rejection
      }
      return callback(new Error('Not allowed by CORS'));
    })
  );

  app.use(
    express.json({
      limit: '1mb',
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use(cookieParser());
  app.use('/api', apiLimiter);

  // Cloud Run / orchestrator Liveness probe (process alive)
  app.get('/api/health/live', (_req, res) => {
    res.status(200).json({
      success: true,
      service: 'BreatheWise AI API',
      status: 'alive',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    });
  });

  // Cloud Run / orchestrator Readiness probe (database required)
  app.get('/api/health/ready', (_req, res) => {
    const dbStatus = getDatabaseStatus();
    const isReady = dbStatus === 'connected';
    res.status(isReady ? 200 : 503).json({
      success: isReady,
      service: 'BreatheWise AI API',
      status: isReady ? 'ready' : 'unavailable',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    });
  });

  // Detailed health check reporting honest DB & provider state
  app.get('/api/health', (_req, res) => {
    const dbStatus = getDatabaseStatus();
    const isConnected = dbStatus === 'connected';
    const providerHealth = buildProviderHealthReport();
    const hasProviderFailures = Boolean(providerHealth.cpcb.lastError || providerHealth.openaq.lastError);

    let overallStatus = 'healthy';
    if (!isConnected) {
      overallStatus = 'unavailable';
    } else if (hasProviderFailures) {
      overallStatus = 'degraded';
    }

    res.status(isConnected ? 200 : 503).json({
      success: isConnected,
      service: 'BreatheWise AI API',
      status: overallStatus,
      database: dbStatus,
      providers: getProviderConfigStatus(),
      providerDetails: providerHealth,
      timestamp: new Date().toISOString(),
    });
  });

  // Refuse database-backed API routes cleanly when DB is unavailable
  app.use('/api', requireDatabaseReady);

  app.use(optionalAuth);
  app.use(maintenanceGuard);

  app.use('/api/auth', authRoutes);
  app.use('/api/air-quality', airQualityRoutes);
  app.use('/api/assistant', assistantRoutes);
  app.use('/api/public', publicRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api', userRoutes);
  app.use('/api', paymentRoutes);

  // Unknown API endpoints always return JSON 404 (never HTML SPA fallback)
  app.use('/api', notFoundHandler);

  // Serve built frontend in production / container deployment (/app/frontend/dist relative to /app/backend)
  const frontendDist = path.resolve(__dirname, '../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(
      express.static(frontendDist, {
        index: 'index.html',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use(errorHandler);

  return app;
}
