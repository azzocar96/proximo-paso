'use client';
import { Lock } from 'lucide-react';
import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { saveSetting } from '@/lib/actions/admin';
import { Alert } from '@/components/ui/Alert';

// Antes: una caja de JSON por ajuste ("Usa comillas para texto"). Ahora cada
// ajuste es un campo normal, agrupado por tema, y el servidor valida la forma.
type Campo =
  | { tipo: 'texto' | 'largo' | 'url' | 'numero' | 'color' | 'lista'; clave?: string; etiqueta: string; ayuda?: string; filas?: number }
  | { tipo: 'si_no'; etiqueta: string; ayuda?: string }
  | { tipo: 'opciones'; etiqueta: string; ayuda?: string; opciones: [string, string][] }
  | { tipo: 'pasos'; etiqueta: string; ayuda?: string }
  | { tipo: 'firmas'; etiqueta: string; ayuda?: string }
  | { tipo: 'ubicacion'; etiqueta: string; ayuda?: string };
type Ajuste = { key: string; titulo: string; ayuda?: string; critico?: boolean; campos: Campo[] };

const ZONAS: [string, string][] = [
  ['America/New_York', 'Este de EE. UU. (Orlando, Miami, Nueva York)'], ['America/Chicago', 'Centro de EE. UU.'],
  ['America/Denver', 'Montaña de EE. UU.'], ['America/Los_Angeles', 'Pacífico de EE. UU.'],
  ['America/Caracas', 'Venezuela'], ['America/Bogota', 'Colombia'], ['America/Mexico_City', 'México (centro)'],
  ['America/Puerto_Rico', 'Puerto Rico'], ['America/Santo_Domingo', 'República Dominicana'],
];

const GRUPOS: { titulo: string; ajustes: Ajuste[] }[] = [
  { titulo: 'La iglesia', ajustes: [
    { key: 'church_name', titulo: 'Nombre de la iglesia', ayuda: 'Sale en toda la app y en los certificados.', campos: [{ tipo: 'texto', etiqueta: 'Nombre' }] },
    { key: 'church_address', titulo: 'Dirección', campos: [{ tipo: 'texto', etiqueta: 'Dirección' }] },
    { key: 'church_contact', titulo: 'Contacto', ayuda: 'Es lo que ve quien necesita ayuda: en Ayuda, al recuperar la contraseña y en la sala de espera del menor.', campos: [
      { tipo: 'texto', clave: 'phone', etiqueta: 'Teléfono o WhatsApp' }, { tipo: 'texto', clave: 'email', etiqueta: 'Correo' }] },
    { key: 'church_timezone', titulo: 'Zona horaria', ayuda: 'Decide qué día es "hoy" para abrir el QR y cerrar inscripciones.', campos: [{ tipo: 'opciones', etiqueta: 'Zona', opciones: ZONAS }] },
    { key: 'brand', titulo: 'Colores y logo', campos: [
      { tipo: 'color', clave: 'primary', etiqueta: 'Color principal' }, { tipo: 'color', clave: 'accent', etiqueta: 'Color secundario' },
      { tipo: 'texto', clave: 'logo_url', etiqueta: 'Logo (ruta o enlace)' }] },
  ] },
  { titulo: 'El curso', ajustes: [
    { key: 'course_name', titulo: 'Nombre del curso', campos: [{ tipo: 'texto', etiqueta: 'Nombre' }] },
    { key: 'step_names', titulo: 'Nombre de los 4 pasos', ayuda: 'Los ciclos nuevos crean sus clases con estos nombres.', campos: [{ tipo: 'pasos', etiqueta: 'Pasos' }] },
    { key: 'program_objectives', titulo: 'Texto de la portada', ayuda: 'El párrafo que presenta el curso en la página de inicio.', campos: [{ tipo: 'largo', etiqueta: 'Texto', filas: 5 }] },
    { key: 'program_schedule', titulo: 'Horario y lugar (portada)', campos: [
      { tipo: 'texto', clave: 'location_name', etiqueta: 'Salón' }, { tipo: 'texto', clave: 'time', etiqueta: 'Hora' },
      { tipo: 'texto', clave: 'when', etiqueta: 'Cuándo' }, { tipo: 'numero', clave: 'duration_min', etiqueta: 'Duración de cada clase (minutos)' },
      { tipo: 'texto', clave: 'cadence', etiqueta: 'Frecuencia (frase)' }, { tipo: 'texto', clave: 'frequency', etiqueta: 'Cada cuánto' },
      { tipo: 'lista', clave: 'months_excluded', etiqueta: 'Meses sin curso', ayuda: 'Separados por coma. Ej.: diciembre, enero' }] },
  ] },
  { titulo: 'Asistencia', ajustes: [
    { key: 'class_location', titulo: 'Lugar de las clases', ayuda: 'Con esto la app comprueba que quien marca asistencia está en el salón. Los ciclos nuevos lo usan automáticamente.', campos: [
      { tipo: 'texto', clave: 'name', etiqueta: 'Nombre del salón' }, { tipo: 'texto', clave: 'address', etiqueta: 'Dirección' },
      { tipo: 'ubicacion', etiqueta: 'Ubicación' },
      { tipo: 'numero', clave: 'radius_m', etiqueta: 'A cuántos metros del salón se acepta la asistencia', ayuda: 'Recomendado: 150. Si a la gente le dice "estás fuera del área" estando dentro, súbelo.' }] },
    { key: 'qr_solo_el_dia', titulo: 'El QR solo se abre el día de la clase', ayuda: 'Apágalo solo para hacer una prueba; con él apagado se puede abrir el QR de cualquier clase cualquier día.', campos: [{ tipo: 'si_no', etiqueta: 'Activado' }] },
    { key: 'default_token_ttl_min', titulo: 'Cuánto dura el QR', campos: [{ tipo: 'numero', etiqueta: 'Minutos', ayuda: 'Entre 5 y 180.' }] },
    { key: 'default_attendance_window_min', titulo: 'Ventana de asistencia', campos: [{ tipo: 'numero', etiqueta: 'Minutos' }] },
  ] },
  { titulo: 'Menores de edad', ajustes: [
    { key: 'allow_minors', titulo: 'Los menores pueden tener cuenta', ayuda: 'Siempre con la autorización de su representante.', critico: true, campos: [{ tipo: 'si_no', etiqueta: 'Permitido' }] },
    { key: 'min_age_without_guardian', titulo: 'Edad desde la que no hace falta representante', critico: true, campos: [{ tipo: 'numero', etiqueta: 'Años' }] },
  ] },
  { titulo: 'Test de personalidad', ajustes: [
    { key: 'assessment_mode', titulo: 'Dónde se hace el test', campos: [{ tipo: 'opciones', etiqueta: 'Modo', opciones: [['internal_test', 'Dentro de esta app'], ['external_url', 'En otra página (enlace)']] }] },
    { key: 'assessment_external_url', titulo: 'Enlace del test externo', ayuda: 'Solo se usa si el test se hace en otra página.', campos: [{ tipo: 'url', etiqueta: 'Enlace' }] },
  ] },
  { titulo: 'Certificado', ajustes: [
    { key: 'certificate_signatures', titulo: 'Firmas del certificado', ayuda: 'Nombre y cargo de quienes firman. Sin firmas, el PDF sale sin ninguna.', campos: [{ tipo: 'firmas', etiqueta: 'Firmas' }] },
    { key: 'certificate_auto_approve', titulo: 'Aprobar certificados automáticamente', ayuda: 'Apagado: cada certificado lo aprueba una persona desde Certificados.', critico: true, campos: [{ tipo: 'si_no', etiqueta: 'Automático' }] },
  ] },
  { titulo: 'Textos y avisos', ajustes: [
    { key: 'privacy_policy', titulo: 'Política de privacidad', campos: [{ tipo: 'largo', etiqueta: 'Texto', filas: 12 }] },
    { key: 'capability_notes', titulo: 'Aviso mientras no haya correo de salida', campos: [{ tipo: 'largo', clave: 'email_outbound', etiqueta: 'Texto', filas: 3 }] },
  ] },
  { titulo: 'Técnico (no tocar sin quien mantiene la app)', ajustes: [
    { key: 'site_url', titulo: 'Dirección de la app', ayuda: 'Se usa en los enlaces que se mandan a los representantes. Cambia solo al mudar de dominio.', critico: true, campos: [{ tipo: 'url', etiqueta: 'Dirección' }] },
    { key: 'email_outbound_ready', titulo: 'La app ya puede enviar correos', ayuda: 'Enciéndelo solo cuando el correo de salida esté conectado y probado.', critico: true, campos: [{ tipo: 'si_no', etiqueta: 'Conectado' }] },
  ] },
];

function SiNo({ valor, onChange, disabled }: { valor: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-2 max-w-xs">
      {[true, false].map((v) => (
        <button key={String(v)} type="button" disabled={disabled} onClick={() => onChange(v)}
          className={`rounded-xl border-2 py-2 font-semibold ${valor === v ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-gray-200 text-gray-600'}`}>
          {v ? 'Sí' : 'No'}
        </button>
      ))}
    </div>
  );
}

function Editor({ ajuste, inicial, bloqueado }: { ajuste: Ajuste; inicial: unknown; bloqueado: boolean }) {
  const [valor, setValor] = useState<any>(inicial);
  const [msg, setMsg] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const [ubicando, setUbicando] = useState(false);
  const router = useRouter();
  const sucio = JSON.stringify(valor) !== JSON.stringify(inicial);

  const leer = (c: Campo) => ('clave' in c && c.clave ? valor?.[c.clave] : valor);
  const escribir = (c: Campo, v: unknown) => {
    setMsg(null);
    setValor((prev: any) => ('clave' in c && c.clave ? { ...(prev ?? {}), [c.clave]: v } : v));
  };

  return (
    <div className="card space-y-3 scroll-mt-4" id={ajuste.key === 'class_location' ? 'lugar' : undefined}>
      <div>
        <p className="font-semibold">{ajuste.titulo} {bloqueado && <Lock className="inline w-3.5 h-3.5 text-gray-500 ml-1 -mt-0.5" aria-hidden />}</p>
        {ajuste.ayuda && <p className="text-xs text-gray-500">{ajuste.ayuda}</p>}
      </div>
      {ajuste.campos.map((c, i) => {
        const v = leer(c);
        const id = `${ajuste.key}-${i}`;
        return (
          <div key={id}>
            {ajuste.campos.length > 1 && <label className="label" htmlFor={id}>{c.etiqueta}</label>}
            {(c.tipo === 'texto' || c.tipo === 'url') && <input id={id} className="input" type={c.tipo === 'url' ? 'url' : 'text'} disabled={bloqueado} value={v ?? ''} onChange={(e) => escribir(c, e.target.value)} placeholder={c.tipo === 'url' ? 'https://…' : undefined} />}
            {c.tipo === 'numero' && <input id={id} className="input max-w-[10rem]" type="number" inputMode="numeric" disabled={bloqueado} value={v ?? ''} onChange={(e) => escribir(c, e.target.value === '' ? '' : Number(e.target.value))} />}
            {c.tipo === 'largo' && <textarea id={id} className="input" rows={c.filas ?? 4} disabled={bloqueado} value={v ?? ''} onChange={(e) => escribir(c, e.target.value)} />}
            {c.tipo === 'color' && (
              <div className="flex items-center gap-2">
                <input id={id} type="color" className="w-12 h-10 rounded border border-gray-200" disabled={bloqueado} value={/^#[0-9a-fA-F]{6}$/.test(v ?? '') ? v : '#000000'} onChange={(e) => escribir(c, e.target.value)} />
                <input className="input max-w-[9rem] font-mono" aria-label={`${c.etiqueta} (código)`} disabled={bloqueado} value={v ?? ''} onChange={(e) => escribir(c, e.target.value)} />
              </div>
            )}
            {c.tipo === 'lista' && <input id={id} className="input" disabled={bloqueado} value={Array.isArray(v) ? v.join(', ') : ''} onChange={(e) => escribir(c, e.target.value.split(',').map((x) => x.trim()).filter(Boolean))} />}
            {c.tipo === 'si_no' && <SiNo valor={v === true} disabled={bloqueado} onChange={(b) => escribir(c, b)} />}
            {c.tipo === 'opciones' && (
              <select id={id} className="input" disabled={bloqueado} value={v ?? ''} onChange={(e) => escribir(c, e.target.value)}>
                {!c.opciones.some(([k]) => k === v) && <option value={v ?? ''}>{String(v ?? '—')}</option>}
                {c.opciones.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
            )}
            {c.tipo === 'pasos' && (
              <div className="grid gap-2">
                {[0, 1, 2, 3].map((n) => (
                  <div key={n} className="flex items-center gap-2">
                    <span className="text-sm text-gray-500 w-14 shrink-0">Paso {n + 1}</span>
                    <input className="input" aria-label={`Nombre del Paso ${n + 1}`} disabled={bloqueado} value={(Array.isArray(v) ? v[n] : '') ?? ''}
                      onChange={(e) => { const arr = [0, 1, 2, 3].map((k) => (Array.isArray(v) ? v[k] : '') ?? ''); arr[n] = e.target.value; escribir(c, arr); }} />
                  </div>
                ))}
              </div>
            )}
            {c.tipo === 'ubicacion' && (
              <div className="space-y-2">
                <p className="text-sm text-gray-700">{typeof valor?.latitude === 'number' && typeof valor?.longitude === 'number'
                  ? <>Guardada: {Number(valor.latitude).toFixed(5)}, {Number(valor.longitude).toFixed(5)} · <a className="text-brand-700 underline" target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${valor.latitude},${valor.longitude}`}>ver en el mapa</a></>
                  : 'Todavía no hay ubicación guardada.'}</p>
                <button type="button" className="btn-secondary w-full" disabled={bloqueado || ubicando} onClick={() => {
                  if (!('geolocation' in navigator)) { setMsg({ error: 'Este navegador no puede dar la ubicación.' }); return; }
                  setUbicando(true); setMsg(null);
                  navigator.geolocation.getCurrentPosition(
                    (pos) => { setUbicando(false); setValor((p: any) => ({ ...(p ?? {}), latitude: Number(pos.coords.latitude.toFixed(7)), longitude: Number(pos.coords.longitude.toFixed(7)) })); setMsg({ success: `Ubicación tomada (precisión de ${Math.round(pos.coords.accuracy)} m). Toca Guardar para dejarla.` }); },
                    () => { setUbicando(false); setMsg({ error: 'No pudimos leer tu ubicación. Dale permiso de ubicación a esta página e intenta de nuevo.' }); },
                    { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 },
                  );
                }}>{ubicando ? 'Buscando tu ubicación…' : 'Estoy en el salón: usar mi ubicación actual'}</button>
                <details>
                  <summary className="cursor-pointer text-xs text-gray-500 py-1">Escribir las coordenadas a mano</summary>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <input className="input" type="number" step="any" aria-label="Latitud" placeholder="Latitud" disabled={bloqueado} value={valor?.latitude ?? ''} onChange={(e) => setValor((p: any) => ({ ...(p ?? {}), latitude: e.target.value === '' ? '' : Number(e.target.value) }))} />
                    <input className="input" type="number" step="any" aria-label="Longitud" placeholder="Longitud" disabled={bloqueado} value={valor?.longitude ?? ''} onChange={(e) => setValor((p: any) => ({ ...(p ?? {}), longitude: e.target.value === '' ? '' : Number(e.target.value) }))} />
                  </div>
                </details>
              </div>
            )}
            {c.tipo === 'firmas' && (
              <div className="space-y-2">
                {(Array.isArray(v) ? v : []).map((f: any, n: number) => (
                  <div key={n} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-center">
                    <input className="input" placeholder="Nombre" aria-label={`Firma ${n + 1}: nombre`} disabled={bloqueado} value={f?.name ?? ''} onChange={(e) => escribir(c, v.map((x: any, k: number) => (k === n ? { ...x, name: e.target.value } : x)))} />
                    <input className="input" placeholder="Cargo" aria-label={`Firma ${n + 1}: cargo`} disabled={bloqueado} value={f?.title ?? ''} onChange={(e) => escribir(c, v.map((x: any, k: number) => (k === n ? { ...x, title: e.target.value } : x)))} />
                    <button type="button" className="text-sm text-red-600 underline px-1 py-2" disabled={bloqueado} onClick={() => escribir(c, v.filter((_: any, k: number) => k !== n))}>Quitar</button>
                  </div>
                ))}
                {(Array.isArray(v) ? v.length : 0) === 0 && <p className="text-sm text-amber-700">Todavía no hay firmas: el certificado sale sin firmar.</p>}
                {(Array.isArray(v) ? v.length : 0) < 4 && <button type="button" className="btn-secondary !py-2" disabled={bloqueado} onClick={() => escribir(c, [...(Array.isArray(v) ? v : []), { name: '', title: '' }])}>Agregar firma</button>}
              </div>
            )}
            {c.ayuda && <p className="text-xs text-gray-500 mt-1">{c.ayuda}</p>}
          </div>
        );
      })}
      {msg?.error && <Alert kind="error">{msg.error}</Alert>}
      {msg?.success && <Alert kind="success">{msg.success}</Alert>}
      {bloqueado
        ? <p className="text-xs text-gray-500">Este ajuste solo lo cambia el administrador o el pastor.</p>
        : <button className="btn-primary !py-2" disabled={pending || !sucio} onClick={() => start(async () => {
            const r = await saveSetting(ajuste.key, valor);
            setMsg(r);
            if (r?.success) router.refresh();
          })}>{pending ? 'Guardando…' : sucio ? 'Guardar' : 'Guardado'}</button>}
    </div>
  );
}

export function SettingsForm({ settings, isSuper }: { settings: { key: string; value: unknown; description: string | null }[]; isSuper: boolean }) {
  const porClave = new Map(settings.map((s) => [s.key, s.value]));
  return (
    <div className="space-y-6">
      {GRUPOS.map((g) => {
        const visibles = g.ajustes.filter((a) => porClave.has(a.key));
        if (visibles.length === 0) return null;
        return (
          <section key={g.titulo} className="space-y-3">
            <h2 className="font-bold text-lg">{g.titulo}</h2>
            {visibles.map((a) => <Editor key={a.key} ajuste={a} inicial={porClave.get(a.key)} bloqueado={!!a.critico && !isSuper} />)}
          </section>
        );
      })}
    </div>
  );
}
