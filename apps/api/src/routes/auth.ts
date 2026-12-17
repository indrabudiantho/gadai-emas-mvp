import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../lib/prisma';
import { env } from '../config/env';
import { requireAuth, AuthUserPayload } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';

const router = Router();

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // max 10 login attempts per IP per 15 minutes
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Terlalu banyak percobaan masuk. Silakan coba lagi dalam 15 menit.',
  },
});

const refreshRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Terlalu banyak permintaan refresh token. Silakan coba beberapa saat lagi.',
  },
});

const loginSchema = z.object({
  email: z.string().email('Format email tidak valid'),
  password: z.string().min(6, 'Password minimal 6 karakter'),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(10),
});

function signTokens(payload: AuthUserPayload) {
  const accessToken = jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn as jwt.SignOptions['expiresIn'],
  });
  const refreshToken = jwt.sign(payload, env.jwtRefreshSecret, {
    expiresIn: env.jwtRefreshExpiresIn as jwt.SignOptions['expiresIn'],
  });
  return { accessToken, refreshToken };
}

router.post('/login', loginRateLimiter, async (req, res, next) => {
  try {
    const body = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({
      where: { email: body.email.toLowerCase() },
      include: { branch: true },
    });

    if (!user || !user.isActive) {
      throw new AppError('Email atau password salah', 401);
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      throw new AppError('Email atau password salah', 401);
    }

    const payload: AuthUserPayload = {
      userId: user.id,
      branchId: user.branchId,
      role: user.role,
      email: user.email,
      name: user.name,
    };

    const { accessToken, refreshToken } = signTokens(payload);

    await prisma.refreshToken.create({
      data: {
        userId: user.id,
        token: refreshToken,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    res.json({
      accessToken,
      refreshToken,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        branchId: user.branchId,
        branchName: user.branch.name,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.post('/refresh', refreshRateLimiter, async (req, res, next) => {
  try {
    const { refreshToken } = refreshSchema.parse(req.body);

    const stored = await prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: { include: { branch: true } } },
    });

    if (!stored || stored.revokedAt || stored.expiresAt < new Date() || !stored.user.isActive) {
      throw new AppError('Refresh token tidak valid atau sudah kedaluwarsa', 401);
    }

    jwt.verify(refreshToken, env.jwtRefreshSecret);

    const payload: AuthUserPayload = {
      userId: stored.user.id,
      branchId: stored.user.branchId,
      role: stored.user.role,
      email: stored.user.email,
      name: stored.user.name,
    };

    const tokens = signTokens(payload);

    await prisma.$transaction([
      prisma.refreshToken.update({
        where: { id: stored.id },
        data: { revokedAt: new Date() },
      }),
      prisma.refreshToken.create({
        data: {
          userId: stored.user.id,
          token: tokens.refreshToken,
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        },
      }),
    ]);

    res.json({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    });
  } catch (err) {
    next(err);
  }
});

router.post('/logout', async (req, res, next) => {
  try {
    const token = typeof req.body?.refreshToken === 'string' ? req.body.refreshToken : null;
    if (token) {
      await prisma.refreshToken.updateMany({
        where: { token, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
    res.json({ message: 'Berhasil keluar' });
  } catch (err) {
    next(err);
  }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      include: { branch: true },
    });
    if (!user) {
      throw new AppError('Pengguna tidak ditemukan', 404);
    }
    res.json({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      branchId: user.branchId,
      branchName: user.branch.name,
      branchCode: user.branch.code,
    });
  } catch (err) {
    next(err);
  }
});

export default router;
