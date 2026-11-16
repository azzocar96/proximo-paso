/**
 * Pide un texto (casi siempre un motivo) en un cuadro propio de la app.
 *
 * Sustituye a `prompt()`: la ventanita del navegador no valida nada (aceptaba
 * un motivo de una letra y el error llegaba después, desde la base), no cabe
 * bien en el teléfono y en la app instalada a veces ni se muestra.
 *
 * Uso:  const motivo = await pedirMotivo('¿Por qué la rechazas?');
 *       if (!motivo) return;            // canceló
 */
export function pedirMotivo(titulo: string, opts: {
  ayuda?: string; inicial?: string; minimo?: number; maximo?: number; boton?: string; peligro?: boolean;
} = {}): Promise<string | null> {
  const minimo = opts.minimo ?? 5;
  const maximo = opts.maximo ?? 500;
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog');
    dlg.className = 'rounded-2xl p-0 w-[min(92vw,28rem)] backdrop:bg-black/50';
    dlg.setAttribute('aria-label', titulo);

    const form = document.createElement('form');
    form.method = 'dialog';
    form.className = 'p-5 space-y-3';

    const h = document.createElement('p');
    h.className = 'font-bold text-lg';
    h.textContent = titulo;

    const ta = document.createElement('textarea');
    ta.className = 'input min-h-24';
    ta.maxLength = maximo;
    ta.value = opts.inicial ?? '';
    ta.setAttribute('aria-label', titulo);

    const nota = document.createElement('p');
    nota.className = 'text-xs text-gray-500';
    nota.textContent = opts.ayuda ?? (minimo > 0 ? 'Obligatorio. Queda registrado.' : 'Opcional.');

    const fila = document.createElement('div');
    fila.className = 'grid grid-cols-2 gap-2 pt-1';
    const cancelar = document.createElement('button');
    cancelar.type = 'button';
    cancelar.className = 'btn-secondary';
    cancelar.textContent = 'Cancelar';
    const ok = document.createElement('button');
    ok.type = 'submit';
    ok.className = opts.peligro ? 'btn-danger' : 'btn-primary';
    ok.textContent = opts.boton ?? 'Confirmar';
    fila.append(cancelar, ok);
    form.append(h, ta, nota, fila);
    dlg.append(form);

    const revisar = () => { ok.disabled = ta.value.trim().length < minimo; };
    const cerrar = (valor: string | null) => { dlg.close(); dlg.remove(); resolve(valor); };
    ta.addEventListener('input', revisar);
    cancelar.addEventListener('click', () => cerrar(null));
    dlg.addEventListener('cancel', (e) => { e.preventDefault(); cerrar(null); });   // tecla Esc
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const v = ta.value.trim();
      if (v.length < minimo) return;
      cerrar(v);
    });

    document.body.append(dlg);
    revisar();
    dlg.showModal();
    ta.focus();
  });
}
