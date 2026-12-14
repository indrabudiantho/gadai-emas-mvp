import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'crypto';
import path from 'path';
import { env } from '../config/env';

const s3Client = new S3Client({
  region: env.s3Region,
  endpoint: env.s3Endpoint,
  forcePathStyle: env.s3ForcePathStyle,
  ...(env.s3AccessKeyId && env.s3SecretAccessKey
    ? {
        credentials: {
          accessKeyId: env.s3AccessKeyId,
          secretAccessKey: env.s3SecretAccessKey,
        },
      }
    : {}),
});

let bucketReady = false;

async function ensureBucketExists(): Promise<void> {
  if (bucketReady) return;
  try {
    await s3Client.send(new HeadBucketCommand({ Bucket: env.s3Bucket }));
    bucketReady = true;
  } catch {
    try {
      await s3Client.send(new CreateBucketCommand({ Bucket: env.s3Bucket }));
      bucketReady = true;
    } catch {
      // Bucket may already exist or be managed externally in AWS
      bucketReady = true;
    }
  }
}

export async function uploadFileToS3(params: {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  folder: 'ktp' | 'collateral';
}): Promise<{ key: string; url: string }> {
  await ensureBucketExists();

  const ext = path.extname(params.originalName) || '.jpg';
  const uniqueId = crypto.randomBytes(12).toString('hex');
  const key = `${params.folder}/${Date.now()}-${uniqueId}${ext}`;

  await s3Client.send(
    new PutObjectCommand({
      Bucket: env.s3Bucket,
      Key: key,
      Body: params.buffer,
      ContentType: params.mimeType,
    })
  );

  const url = await getPresignedDownloadUrl(key);
  return { key, url };
}

export async function getPresignedDownloadUrl(key: string): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: env.s3Bucket,
    Key: key,
  });

  const signed = await getSignedUrl(s3Client, command, { expiresIn: 3600 });

  // When running in Docker, rewrite internal MinIO hostname to browser-accessible public URL
  if (env.s3Endpoint && env.s3PublicUrl && env.s3Endpoint !== env.s3PublicUrl) {
    return signed.replace(env.s3Endpoint, env.s3PublicUrl);
  }
  return signed;
}
