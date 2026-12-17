import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { ALLOWED_IMAGE_MIMES, detectAllowedImage } from '../lib/imageValidation';
import { uploadFileToS3, getPresignedDownloadUrl } from '../services/storageService';

const router = Router();

const uploadRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Terlalu banyak unggahan file. Silakan coba lagi dalam beberapa menit.',
  },
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_IMAGE_MIMES.has(file.mimetype)) {
      cb(new AppError('Hanya file gambar JPG, PNG, atau WebP yang diperbolehkan', 400));
      return;
    }
    cb(null, true);
  },
});

router.use(requireAuth);

router.post('/', uploadRateLimiter, upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('File gambar wajib diunggah', 400);
    }

    const detected = detectAllowedImage(req.file.buffer);
    if (!detected) {
      throw new AppError(
        'Konten file tidak valid. Pastikan file benar-benar gambar JPG, PNG, atau WebP.',
        400
      );
    }

    const folder = req.body.folder === 'ktp' ? 'ktp' : 'collateral';
    const result = await uploadFileToS3({
      buffer: req.file.buffer,
      originalName: `upload${detected.extension}`,
      mimeType: detected.mimeType,
      folder,
    });

    res.status(201).json({ data: result });
  } catch (err) {
    next(err);
  }
});

router.get('/signed-url', async (req, res, next) => {
  try {
    const key = typeof req.query.key === 'string' ? req.query.key : '';
    if (!key) {
      throw new AppError('Parameter key wajib diisi', 400);
    }
    const url = await getPresignedDownloadUrl(key);
    res.json({ data: { key, url } });
  } catch (err) {
    next(err);
  }
});

export default router;
