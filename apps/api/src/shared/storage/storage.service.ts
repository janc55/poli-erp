import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { extname } from 'path';
import {
  LocalStorageProvider,
  S3StorageProvider,
  StorageProvider,
} from './storage.provider';

const EXTENSION_BY_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

@Injectable()
export class StorageService {
  private readonly logger = new Logger('Storage');
  private readonly provider: StorageProvider;

  constructor(private config: ConfigService) {
    const driver = this.config.get<string>('STORAGE_DRIVER', 'local');
    if (driver === 's3') {
      const bucket = this.config.get<string>('S3_BUCKET');
      if (!bucket) {
        throw new Error(
          '[storage] STORAGE_DRIVER=s3 requiere la variable S3_BUCKET',
        );
      }
      this.provider = new S3StorageProvider({
        bucket,
        region: this.config.get<string>('S3_REGION', 'us-east-1'),
        accessKey: this.config.get<string>('S3_ACCESS_KEY'),
        secretKey: this.config.get<string>('S3_SECRET_KEY'),
        endpoint: this.config.get<string>('S3_ENDPOINT'),
      });
      this.logger.log(`Almacenamiento S3: ${bucket}`);
    } else {
      const basePath = this.config.get<string>('STORAGE_LOCAL_PATH', './uploads');
      this.provider = new LocalStorageProvider(basePath);
      this.logger.log(`Almacenamiento local: ${basePath}`);
    }
  }

  buildKey(clinicId: string, patientId: string, mimeType: string): string {
    const extension = EXTENSION_BY_MIME[mimeType] ?? '';
    return `${clinicId}/${patientId}/${randomUUID()}${extension}`;
  }

  save(key: string, data: Buffer) {
    return this.provider.save(key, data);
  }

  read(key: string) {
    return this.provider.read(key);
  }

  delete(key: string) {
    return this.provider.delete(key);
  }

  extensionFor(mimeType: string, fileName: string): string {
    return EXTENSION_BY_MIME[mimeType] ?? extname(fileName).toLowerCase();
  }
}
