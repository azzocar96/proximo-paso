import { describe, it, expect } from 'vitest';
import { churchLocalToUtcISO, utcToChurchLocal, validTz } from '@/lib/tz';

const NY = 'America/New_York';

describe('hora de la iglesia → UTC', () => {
  it('invierno (EST, UTC-5): 23:59 del 8-nov es 04:59 UTC del 9-nov', () => {
    expect(churchLocalToUtcISO('2026-11-08T23:59', NY)).toBe('2026-11-09T04:59:00.000Z');
  });
  it('verano (EDT, UTC-4): 4:30 PM del 4-oct es 20:30 UTC', () => {
    expect(churchLocalToUtcISO('2026-10-04T16:30', NY)).toBe('2026-10-04T20:30:00.000Z');
  });
  it('el día del cambio de horario (1-nov-2026) cae bien a cada lado', () => {
    expect(churchLocalToUtcISO('2026-11-01T00:30', NY)).toBe('2026-11-01T04:30:00.000Z'); // aún EDT
    expect(churchLocalToUtcISO('2026-11-01T12:00', NY)).toBe('2026-11-01T17:00:00.000Z'); // ya EST
  });
  it('vacío o basura → null', () => {
    expect(churchLocalToUtcISO('', NY)).toBeNull();
    expect(churchLocalToUtcISO(null, NY)).toBeNull();
    expect(churchLocalToUtcISO('ayer a las 5', NY)).toBeNull();
  });
});

describe('UTC → hora de la iglesia (para mostrar en el formulario)', () => {
  it('lo guardado en la base se muestra como lo escribió el admin', () => {
    expect(utcToChurchLocal('2026-11-09 04:59:00+00', NY)).toBe('2026-11-08T23:59');
    expect(utcToChurchLocal('2026-10-04T20:30:00Z', NY)).toBe('2026-10-04T16:30');
  });
  it('ida y vuelta da lo mismo', () => {
    for (const v of ['2026-03-08T03:30', '2026-07-04T09:15', '2026-12-31T23:59']) {
      expect(utcToChurchLocal(churchLocalToUtcISO(v, NY), NY)).toBe(v);
    }
  });
  it('vacío → cadena vacía', () => {
    expect(utcToChurchLocal(null, NY)).toBe('');
  });
});

describe('zona inválida en app_settings', () => {
  it('cae a America/New_York en vez de romper', () => {
    expect(validTz('Marte/Base')).toBe(NY);
    expect(validTz(undefined)).toBe(NY);
    expect(validTz('America/Caracas')).toBe('America/Caracas');
  });
});
