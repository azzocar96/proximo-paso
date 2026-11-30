import { describe, it, expect } from 'vitest';
import { ics, bloqueFecha, hora } from '@/lib/eventos';
import { categoriaDe } from '@/lib/notif';

const ev = {
  id: '11111111-2222-3333-4444-555555555555', title: 'Cena de Navidad, con todos; y más',
  starts_at: '2026-12-06T21:30:00.000Z', ends_at: null, location: 'Salón Australia', description: 'Trae un plato.\nHabrá niños.',
};

describe('eventos', () => {
  it('el .ics va en UTC, escapa comas y punto y coma, y dura 2 h si no tiene fin', () => {
    const t = ics(ev, 'https://proximopasofl.com/eventos/x');
    expect(t).toContain('DTSTART:20261206T213000Z');
    expect(t).toContain('DTEND:20261206T233000Z');
    expect(t).toContain('SUMMARY:Cena de Navidad\\, con todos\\; y más');
    expect(t).toContain('\r\n');
    for (const l of t.split('\r\n')) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
  it('la fecha y la hora salen en la hora de Orlando', () => {
    // 21:30 UTC del 6-dic = 4:30 PM en Orlando (EST)
    expect(bloqueFecha(ev.starts_at, 'America/New_York')).toEqual({ mes: 'DIC', dia: '6' });
    expect(hora(ev.starts_at, 'America/New_York')).toMatch(/^4:30/);
    // 03:00 UTC del 7-dic sigue siendo 6-dic en Orlando
    expect(bloqueFecha('2026-12-07T03:00:00Z', 'America/New_York').dia).toBe('6');
  });
  it('cada aviso cae en su categoría del teléfono', () => {
    expect(categoriaDe('message')).toBe('mensajes');
    expect(categoriaDe('event_cancel')).toBe('eventos');
    expect(categoriaDe('post')).toBe('comunidad');
    expect(categoriaDe('request_new')).toBe('ministerios');
    expect(categoriaDe('attendance')).toBe('curso');
    expect(categoriaDe('announcement')).toBe('avisos');
  });
});
