'use client';
import { useRef, useState } from 'react';
import { useFormState, useFormStatus } from 'react-dom';
import { ImagePlus, X } from 'lucide-react';
import { guardarEvento } from '@/lib/actions/comunidad';
import { subirFoto } from '@/lib/fotos';
import { Alert } from '@/components/ui/Alert';

type Inicial = {
  id?: string; title?: string; description?: string | null; starts_local?: string; ends_local?: string;
  location?: string | null; ministry_id?: string | null; image_path?: string | null; image_url?: string | null;
};

function Guardar({ nuevo, subiendo }: { nuevo: boolean; subiendo: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button className="btn-primary w-full" disabled={pending || subiendo}>
      {subiendo ? 'Subiendo la foto…' : pending ? 'Guardando…' : nuevo ? 'Publicar evento' : 'Guardar cambios'}
    </button>
  );
}

export function FormEvento({ inicial = {}, opciones, minimo }: {
  inicial?: Inicial;
  opciones: { general: boolean; ministries: { id: string; name: string }[] };
  minimo: string;
}) {
  const [state, action] = useFormState(guardarEvento, null);
  const [foto, setFoto] = useState<{ path: string | null; url: string | null }>({ path: inicial.image_path ?? null, url: inicial.image_url ?? null });
  const [subiendo, setSubiendo] = useState(false);
  const [errFoto, setErrFoto] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const nuevo = !inicial.id;

  const elegir = async (f?: File) => {
    if (!f) return;
    setErrFoto(null); setSubiendo(true);
    try {
      const path = await subirFoto(f, 'eventos');
      setFoto({ path, url: URL.createObjectURL(f) });
    } catch (e) {
      setErrFoto(e instanceof Error ? e.message : 'No se pudo subir la foto.');
    } finally {
      setSubiendo(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <form action={action} className="space-y-5">
      {state?.error && <Alert kind="error">{state.error}</Alert>}
      {inicial.id && <input type="hidden" name="id" value={inicial.id} />}
      <input type="hidden" name="image_path" value={foto.path ?? ''} />

      <div>
        <label htmlFor="title" className="label">Nombre del evento</label>
        <input id="title" name="title" className="input" required minLength={3} maxLength={120}
          defaultValue={inicial.title} placeholder="Ej.: Cena de Navidad" />
      </div>

      {nuevo ? (
        <div>
          <label htmlFor="ministry_id" className="label">¿Para quién es?</label>
          <select id="ministry_id" name="ministry_id" className="input" defaultValue={opciones.general ? 'general' : opciones.ministries[0]?.id}>
            {opciones.general && <option value="general">Toda la iglesia</option>}
            {opciones.ministries.map((m) => <option key={m.id} value={m.id}>Solo {m.name}</option>)}
          </select>
          <p className="text-sm text-gray-500 mt-1.5">Les llega un aviso a su teléfono al publicarlo.</p>
        </div>
      ) : (
        <input type="hidden" name="ministry_id" value={inicial.ministry_id ?? 'general'} />
      )}

      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="starts_at" className="label">Empieza</label>
          <input id="starts_at" name="starts_at" type="datetime-local" className="input" required
            min={nuevo ? minimo : undefined} defaultValue={inicial.starts_local} />
        </div>
        <div>
          <label htmlFor="ends_at" className="label">Termina <span className="font-normal text-gray-500">(opcional)</span></label>
          <input id="ends_at" name="ends_at" type="datetime-local" className="input" defaultValue={inicial.ends_local} />
        </div>
      </div>

      <div>
        <label htmlFor="location" className="label">Lugar</label>
        <input id="location" name="location" className="input" maxLength={200}
          defaultValue={inicial.location ?? ''} placeholder="Ej.: Salón Australia" />
      </div>

      <div>
        <label htmlFor="description" className="label">Detalles <span className="font-normal text-gray-500">(opcional)</span></label>
        <textarea id="description" name="description" className="input min-h-28" maxLength={4000}
          defaultValue={inicial.description ?? ''} placeholder="Qué traer, a quién preguntar, si hay costo…" />
      </div>

      <div>
        <p className="label">Foto <span className="font-normal text-gray-500">(opcional)</span></p>
        {errFoto && <div className="mb-2"><Alert kind="error">{errFoto}</Alert></div>}
        {foto.url ? (
          <div className="relative">
            <img src={foto.url} alt="Foto del evento" className="w-full max-h-56 object-cover rounded-xl" />
            <button type="button" onClick={() => setFoto({ path: null, url: null })}
              className="absolute top-2 right-2 p-2.5 rounded-full bg-white/95 text-gray-700 shadow" aria-label="Quitar la foto">
              <X className="w-4 h-4" aria-hidden />
            </button>
          </div>
        ) : (
          <button type="button" onClick={() => input.current?.click()} disabled={subiendo}
            className="w-full rounded-xl border border-dashed border-gray-300 py-8 text-sm text-gray-600 inline-flex flex-col items-center gap-2 hover:border-gray-400">
            <ImagePlus className="w-6 h-6 text-gray-500" aria-hidden />
            {subiendo ? 'Subiendo…' : 'Agregar una foto'}
          </button>
        )}
        <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden
          onChange={(e) => elegir(e.target.files?.[0])} />
      </div>

      <Guardar nuevo={nuevo} subiendo={subiendo} />
    </form>
  );
}
