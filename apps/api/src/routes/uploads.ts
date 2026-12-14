import { Router } from 'express';
import multer from 'multer';
import { requireAuth } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { uploadFileToS3, getPresignedDownloadUrl } from '../services/storageService';

const router = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB max
  fileFilter: (_req, file, cb) => {
    if (!file.mimetype.startsWith('image/')) {
      cb(new AppError('Hanya file gambar (JPG/PNG/WebP) yang diperbolehkan', 400));
      return;
    }
    cb(null, true);
  },
});

router.use(requireAuth);

router.post('/', upload.single('file'), async (req, res, next) => {
  try {
    if (!req.file) {
      throw new AppError('File gambar wajib diunggah', 400);
    }
    const folder = req.body.folder === 'ktp' ? 'ktp' : 'collateral';
    const result = await uploadFileToS3({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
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
