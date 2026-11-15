import { describe, it, expect } from 'vitest';
import { safeNext } from '@/lib/safe-next';

describe('safeNext — destino después de entrar', () => {
  it('respeta rutas internas (el QR escaneado sin sesión)', () => {
    expect(safeNext('/a/0123abcd')).toBe('/a/0123abcd');
    expect(safeNext('/curso')).toBe('/curso');
    expect(safeNext('/admin/ciclos?x=1')).toBe('/admin/ciclos?x=1');
    expect(safeNext('/restablecer')).toBe('/restablecer');
  });
  it('sin next, o vacío, va al destino por defecto', () => {
    expect(safeNext(null)).toBe('/inicio');
    expect(safeNext(undefined)).toBe('/inicio');
    expect(safeNext('')).toBe('/inicio');
    expect(safeNext('', '')).toBe('');
  });
  it('rechaza redirects abiertos', () => {
    for (const malo of [
      '//sitio-falso.com', '/\\sitio-falso.com', 'https://sitio-falso.com', 'sitio-falso.com',
      '@sitio-falso.com', 'javascript:alert(1)', '/\t/sitio-falso.com', ' //sitio-falso.com',
      '/a\\b', '/a b', '/x\n',
    ]) {
      expect(safeNext(malo), malo).toBe('/inicio');
    }
  });
  it('no devuelve a las pantallas de acceso', () => {
    expect(safeNext('/login')).toBe('/inicio');
    expect(safeNext('/registro?next=/a/1')).toBe('/inicio');
  });
});
