import { describe, it, expect } from 'vitest';
import { revisarCorreo } from '@/lib/email-typos';

describe('revisarCorreo — errores de dedo al registrarse', () => {
  it('terminaciones que no existen son imposibles y proponen .com', () => {
    expect(revisarCorreo('ana@hotmail.coom')).toEqual({ sugerencia: 'ana@hotmail.com', imposible: true });
    expect(revisarCorreo('ana@gmail.con')).toEqual({ sugerencia: 'ana@gmail.com', imposible: true });
    expect(revisarCorreo('Ana@Yahoo.CMO')).toEqual({ sugerencia: 'ana@yahoo.com', imposible: true });
  });
  it('dominios parecidos a uno conocido solo se sugieren', () => {
    expect(revisarCorreo('ana@gmial.com')).toEqual({ sugerencia: 'ana@gmail.com', imposible: false });
    expect(revisarCorreo('ana@hotmial.com')).toEqual({ sugerencia: 'ana@hotmail.com', imposible: false });
    expect(revisarCorreo('ana@gmail.co')).toEqual({ sugerencia: 'ana@gmail.com', imposible: false });
  });
  it('las dos cosas a la vez', () => {
    expect(revisarCorreo('ana@gmial.con')).toEqual({ sugerencia: 'ana@gmail.com', imposible: true });
  });
  it('correos buenos no se tocan', () => {
    for (const ok of ['ana@gmail.com', 'ana@hotmail.com', 'a.b+c@iglesia.org', 'x@empresa.com.co', 'x@mail.co', 'x@uni.edu']) {
      expect(revisarCorreo(ok), ok).toEqual({ sugerencia: null, imposible: false });
    }
  });
  it('texto que no es un correo no revienta', () => {
    expect(revisarCorreo('')).toEqual({ sugerencia: null, imposible: false });
    expect(revisarCorreo('ana@')).toEqual({ sugerencia: null, imposible: false });
  });
});
