import { S3Client, PutObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import fs from 'fs';
import path from 'path';

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME &&
      process.env.R2_PUBLIC_URL
  );
}

function getR2Client(): S3Client {
  const accountId = process.env.R2_ACCOUNT_ID!;
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
    },
  });
}

export function getLocalMediaDir(): string {
  const root = process.env.TYM_LOCAL_DATA_DIR || path.join(process.cwd(), '.tym-local-data');
  const dir = path.join(root, 'media');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export async function createMediaUploadTarget(params: {
  r2Key: string;
  mimeType: string;
  origin: string;
}): Promise<{ uploadUrl: string; publicUrl: string; mode: 'r2' | 'local' }> {
  if (isR2Configured()) {
    const client = getR2Client();
    const cmd = new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME!,
      Key: params.r2Key,
      ContentType: params.mimeType,
    });
    const uploadUrl = await getSignedUrl(client, cmd, { expiresIn: 900 });
    const base = process.env.R2_PUBLIC_URL!.replace(/\/$/, '');
    return {
      uploadUrl,
      publicUrl: `${base}/${params.r2Key}`,
      mode: 'r2',
    };
  }

  // Zero-config Local Pilot Mode: direct PUT to local route handler
  const safeEncodedKey = encodeURIComponent(params.r2Key);
  return {
    uploadUrl: `${params.origin}/api/media/local-file?key=${safeEncodedKey}`,
    publicUrl: `${params.origin}/api/media/local-file?key=${safeEncodedKey}`,
    mode: 'local',
  };
}

export async function uploadBufferObject(params: {
  r2Key: string;
  buffer: Buffer;
  mimeType: string;
  origin: string;
  cacheControl?: string;
}): Promise<{ publicUrl: string; mode: 'r2' | 'local' }> {
  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: params.r2Key,
        Body: params.buffer,
        ContentType: params.mimeType,
        CacheControl: params.cacheControl ?? 'no-cache',
      })
    );
    const base = process.env.R2_PUBLIC_URL!.replace(/\/$/, '');
    return {
      publicUrl: `${base}/${params.r2Key}`,
      mode: 'r2',
    };
  }

  const filePath = resolveSafeLocalMediaPath(params.r2Key);
  fs.writeFileSync(filePath, params.buffer);
  const safeEncodedKey = encodeURIComponent(params.r2Key);
  return {
    publicUrl: `${params.origin}/api/media/local-file?key=${safeEncodedKey}`,
    mode: 'local',
  };
}

export async function deleteMediaObject(r2Key: string): Promise<void> {
  if (isR2Configured()) {
    const client = getR2Client();
    await client.send(
      new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME!,
        Key: r2Key,
      })
    );
    return;
  }

  const filePath = resolveSafeLocalMediaPath(r2Key);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export function resolveSafeLocalMediaPath(r2Key: string): string {
  const base = getLocalMediaDir();
  const safeName = r2Key.replace(/[^a-zA-Z0-9._-]/g, '_');
  const full = path.resolve(base, safeName);
  if (!full.startsWith(base)) {
    throw new Error('Invalid media key');
  }
  return full;
}
