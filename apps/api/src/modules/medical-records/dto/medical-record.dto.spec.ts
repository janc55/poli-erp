import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateMedicalRecordDto } from './medical-record.dto';

const basePayload = {
  patientId: 'patient-1',
  reason: 'Control',
};

describe('CreateMedicalRecordDto.vitalSigns', () => {
  it('acepta signos vitales válidos y anidados', async () => {
    const dto = plainToInstance(CreateMedicalRecordDto, {
      ...basePayload,
      vitalSigns: {
        bloodPressureSystolic: 120,
        bloodPressureDiastolic: 80,
        heartRate: 72,
        temperature: 36.5,
        oxygenSaturation: 98,
      },
    });

    const errors = await validate(dto);
    expect(errors).toHaveLength(0);
  });

  it('rechaza valores fuera de rango en signos vitales', async () => {
    const dto = plainToInstance(CreateMedicalRecordDto, {
      ...basePayload,
      vitalSigns: {
        bloodPressureSystolic: 500,
        heartRate: 72,
      },
    });

    const errors = await validate(dto);
    const vitalSignsError = errors.find((error) => error.property === 'vitalSigns');
    expect(vitalSignsError?.children?.some(
      (child) => child.property === 'bloodPressureSystolic',
    )).toBe(true);
  });

  it('rechaza propiedades anidadas desconocidas', async () => {
    const dto = plainToInstance(CreateMedicalRecordDto, {
      ...basePayload,
      vitalSigns: {
        bloodPressureSystolic: 120,
        unknownField: 'x',
      },
    });

    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });
    expect(errors.length).toBeGreaterThan(0);
  });
});
