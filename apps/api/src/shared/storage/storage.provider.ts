import { mkdir, readFile, unlink, writeFile } from 'fs/promises';
import { dirname, isAbsolute, normalize, resolve } from 'path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

export interface StorageProvider {
  save(key: string, data: Buffer): Promise<void>;
  read(key: string): Promise<Buffer>;
  delete(key: string): Promise<void>;
}

function assertSafeKey(key: string) {
  const normalized = normalize(key).replace(/\\/g, '/');
  if (
    !normalized ||
    isAbsolute(normalized) ||
    normalized.startsWith('..') ||
    normalized.includes('/../')
  ) {
    throw new Error(`STORAGE_INVALID_KEY:${key}`);
  }
  return normalized;
}

export class LocalStorageProvider implements StorageProvider {
  private readonly basePath: string;

  constructor(basePath: string) {
    this.basePath = resolve(basePath);
  }

  async save(key: string, data: Buffer): Promise<void> {
    const target = this.target(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async read(key: string): Promise<Buffer> {
    return readFile(this.target(key));
  }

  async delete(key: string): Promise<void> {
    await unlink(this.target(key));
  }

  /** Ruta local absoluta para pruebas o tareas de mantenimiento. */
  pathFor(key: string): string {
    return this.target(key);
  }

  private target(key: string): string {
    const safe = assertSafeKey(key);
    const target = resolve(this.basePath, safe);
    if (!target.startsWith(this.basePath)) {
      throw new Error(`STORAGE_INVALID_KEY:${key}`);
    }
    return target;
  }
}

export interface S3StorageOptions {
  bucket: string;
  region: string;
  accessKey?: string;
  secretKey?: string;
  endpoint?: string;
}

export class S3StorageProvider implements StorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: S3StorageOptions) {
    this.bucket = options.bucket;
    this.client = new S3Client({
      region: options.region,
      ...(options.endpoint && { endpoint: options.endpoint, forcePathStyle: true }),
      ...(options.accessKey &&
        options.secretKey && {
          credentials: {
            accessKeyId: options.accessKey,
            secretAccessKey: options.secretKey,
          },
        }),
    });
  }

  async save(key: string, data: Buffer): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: assertSafeKey(key),
        Body: data,
      }),
    );
  }

  async read(key: string): Promise<Buffer> {
    const result = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: assertSafeKey(key),
      }),
    );
    if (!result.Body) throw new Error('STORAGE_EMPTY_OBJECT');
    return Buffer.from(await result.Body.transformToByteArray());
  }

  async delete(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: assertSafeKey(key),
      }),
    );
  }
}
