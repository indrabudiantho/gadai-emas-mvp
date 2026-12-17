import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { env } from './config/env';
import { errorHandler } from './middleware/errorHandler';
import authRoutes from './routes/auth';
import customerRoutes from './routes/customers';
import goldRateRoutes from './routes/goldRates';
import loanRoutes from './routes/loans';
import vaultRoutes from './routes/vault';
import dashboardRoutes from './routes/dashboard';
import uploadRoutes from './routes/uploads';

export function createApp() {
  const app = express();

  // Trust 1 reverse-proxy hop (Nginx / AWS ALB) so rate limiting uses real client IP
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin.split(',').map((o) => o.trim()),
      credentials: true,
    })
  );
  app.use(express.json({ limit: '5mb' }));

  const apiRateLimiter = rateLimit({
    windowMs: 60 * 1000, // 1 minute
    max: 120, // 120 requests per minute per IP
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      error: 'Terlalu banyak permintaan ke server. Silakan tunggu sebentar.',
    },
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'gadai-emas-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', apiRateLimiter);

  app.use('/api/auth', authRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/gold-rates', goldRateRoutes);
  app.use('/api/loans', loanRoutes);
  app.use('/api/vault', vaultRoutes);
  app.use('/api/dashboard', dashboardRoutes);
  app.use('/api/uploads', uploadRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan' });
  });

  app.use(errorHandler);

  return app;
}
