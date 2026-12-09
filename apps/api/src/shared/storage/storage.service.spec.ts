import { join } from 'path';
import { tmpdir } from 'os';
import { rm } from 'fs/promises';
import { ConfigService } from '@nestjs/config';
import { LocalStorageProvider } from './storage.provider';
import { StorageService } from './storage.service';

describe('LocalStorageProvider', () => {
  const basePath = join(
    tmpdir(),
    `poli-erp-storage-test-${process.pid}-${Date.now()}`,
  );
  const provider = new LocalStorageProvider(basePath);

  afterAll(async () => {
    await rm(basePath, { recursive: true, force: true });
  });

  it('guarda, lee y elimina un archivo', async () => {
    const key = 'clinic-1/patient-1/archivo.pdf';
    await provider.save(key, Buffer.from('%PDF-test'));

    const content = await provider.read(key);
    expect(content.toString()).toBe('%PDF-test');

    await provider.delete(key);
    await expect(provider.read(key)).rejects.toThrow();
  });

  it('rechaza claves con path traversal', async () => {
    await expect(
      provider.save('../escape.pdf', Buffer.from('x')),
    ).rejects.toThrow('STORAGE_INVALID_KEY');
    await expect(
      provider.read('..\\escape.pdf'),
    ).rejects.toThrow('STORAGE_INVALID_KEY');
    await expect(
      provider.read('/absolute.pdf'),
    ).rejects.toThrow('STORAGE_INVALID_KEY');
  });
});

describe('StorageService', () => {
  it('construye claves aisladas por clínica y paciente', () => {
    const config = {
      get: jest.fn((key: string, fallback?: unknown) =>
        key === 'STORAGE_LOCAL_PATH' ? join(tmpdir(), 'poli-storage') : fallback,
      ),
    };
    const service = new StorageService(config as unknown as ConfigService);

    const key = service.buildKey('clinic-1', 'patient-1', 'application/pdf');
    expect(key).toMatch(
      /^clinic-1\/patient-1\/[0-9a-f-]{36}\.pdf$/,
    );

    const imageKey = service.buildKey('clinic-1', 'patient-1', 'image/png');
    expect(imageKey.endsWith('.png')).toBe(true);
  });
});
