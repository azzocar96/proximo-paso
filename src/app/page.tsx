import Link from 'next/link';
import { ArrowRight, MapPin, CheckCircle2 } from 'lucide-react';
import { getSettings, str, arr, obj } from '@/lib/settings';

// Siempre en vivo: la caché de 60 s de getSettings ya da la velocidad; lo que
// no queremos es que el texto quede congelado en el momento del deploy.
export const dynamic = 'force-dynamic';

const FALLBACK_STEPS = [
  { name: 'Sígueme', hint: 'Da el primer paso para conocer y seguir a Jesús.' },
  { name: 'Intimidad con Dios', hint: 'Cultiva una relación cercana y personal con Dios.' },
  { name: 'Compañerismo con los de adentro', hint: 'Conéctate con tu iglesia y descubre tu propósito.' },
  { name: 'Influencia hacia los de afuera', hint: 'Sirve a otros y multiplica lo que has recibido.' },
];

const FALLBACK_OBJECTIVES =
  'El Programa Próximo Paso tiene como finalidad ayudar a los participantes a seguir a Jesús, ' +
  'conectarse con la iglesia, descubrir su propósito y servir a otros. Consta de cuatro pasos ' +
  'presenciales diseñados para guiar a cada persona en su caminar de fe y servicio.';

type Schedule = {
  location_name?: string; time?: string; when?: string;
  duration_min?: number; frequency?: string;
  // "cadence": aclara que no es "una clase al mes" — los 4 pasos se dictan uno
  // por cada domingo de un mismo mes, y ese ciclo se repite todos los meses
  // excepto diciembre y enero (ver "frequency" para el rótulo corto existente).
  cadence?: string; months_excluded?: string[];
};
const FALLBACK_SCHEDULE: Schedule = {
  location_name: 'Salón Australia, Summit',
  time: '4:30 PM',
  when: 'después del servicio principal',
  duration_min: 20,
  frequency: 'mensual',
  cadence: 'un paso cada domingo del mes',
  months_excluded: ['diciembre', 'enero'],
};

export default async function Landing() {
  let church = 'Iglesia Global Orlando';
  let address = '735 Herndon Ave, Orlando, FL 32803';
  let course = 'Próximo Paso';
  let objectives = FALLBACK_OBJECTIVES;
  let stepNames = FALLBACK_STEPS.map((s) => s.name);
  let schedule: Schedule = FALLBACK_SCHEDULE;
  try {
    const s = await getSettings([
      'church_name', 'church_address', 'course_name',
      'program_objectives', 'step_names', 'program_schedule',
    ]);
    church = str(s, 'church_name', church);
    address = str(s, 'church_address', address);
    course = str(s, 'course_name', course);
    objectives = str(s, 'program_objectives', objectives);
    stepNames = arr(s, 'step_names', stepNames);
    schedule = obj<Schedule>(s, 'program_schedule', schedule);
  } catch (e) {
    console.error('[settings]', (e as Error)?.message ?? e);
  }

  const steps = stepNames.map((name, i) => ({ name, hint: FALLBACK_STEPS[i]?.hint ?? '' }));
  const months = schedule.months_excluded?.length
    ? `todo el año excepto ${schedule.months_excluded.join(' y ')}`
    : 'todos los meses del año';

  return (
    <main className="min-h-screen overflow-hidden bg-white">
      {/* Encabezado */}
      <header className="relative z-20 flex items-center justify-between px-6 py-5 max-w-5xl mx-auto">
        <img src="/logo.png" alt={course} className="h-8 w-auto" />
        <Link href="/login" className="inline-flex items-center gap-1.5 py-2.5 text-sm font-semibold text-gray-700 hover:text-brand-700 transition-colors">
          Iniciar sesión <ArrowRight className="w-4 h-4" aria-hidden />
        </Link>
      </header>

      {/* Hero */}
      {/* Crítica visual del 28-nov-2026: sin halos, rejilla ni degradados de
          adorno. Es una iglesia, no un producto de software: color plano. */}
      <section className="px-6 pt-10 pb-20 max-w-5xl mx-auto">
        <div className="text-center max-w-2xl mx-auto space-y-6">
          <h1 className="text-5xl sm:text-6xl font-extrabold tracking-tight text-gray-900">
            Da tu {course}
          </h1>
          <p className="text-lg text-gray-600 leading-relaxed">El curso de membresía de {church}: cuatro clases cortas{schedule.when ? `, ${schedule.when}` : ''}. Una por semana.</p>
          <div className="grid sm:grid-cols-2 gap-3 max-w-lg mx-auto pt-2">
            <Link href="/registro" className="btn-primary w-full !py-3 !text-base">Crear mi cuenta</Link>
            <Link href="/login" className="btn-secondary w-full !py-3 !text-base">Ya tengo cuenta: entrar</Link>
          </div>
          <p className="text-sm text-gray-600 inline-flex items-start justify-center gap-1.5">
            <MapPin className="w-4 h-4 text-brand-700 shrink-0 mt-0.5" aria-hidden /> <span>{address}</span>
          </p>
        </div>
      </section>

      {/* Los 4 pasos: el orden importa (cada uno abre el siguiente), por eso van numerados y en línea. */}
      <section className="py-16 bg-gray-50/80 border-y border-gray-100">
        <div className="max-w-5xl mx-auto px-6 grid md:grid-cols-2 gap-10">
          <div className="space-y-3">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-gray-900">Los 4 pasos</h2>
            <p className="text-gray-600 leading-relaxed max-w-prose">{objectives}</p>
          </div>
          <ol className="space-y-6">
            {steps.map((s, i) => (
              <li key={s.name} className="flex gap-4">
                <span className="flex items-center justify-center w-9 h-9 shrink-0 rounded-full bg-brand-700 text-white font-bold" aria-hidden>{i + 1}</span>
                <div className="pt-1">
                  <h3 className="font-bold text-gray-900 leading-snug"><span className="sr-only">Paso {i + 1}: </span>{s.name}</h3>
                  {s.hint && <p className="text-sm text-gray-600 mt-0.5">{s.hint}</p>}
                </div>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Cómo funciona */}
      <section className="px-6 py-16 max-w-5xl mx-auto">
        <div className="grid md:grid-cols-2 gap-10 items-start">
          <div className="space-y-5">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-gray-900">Cómo funciona</h2>
            <p className="text-gray-600 leading-relaxed">
              {course} es presencial. Cada clase dura unos {schedule.duration_min ?? 20} minutos:
              el reto no es el tiempo, es dar el paso.
            </p>
            <div className="rounded-xl bg-brand-50 p-4 text-sm text-gray-700 flex gap-3">
              <CheckCircle2 className="w-5 h-5 text-brand-700 shrink-0 mt-0.5" aria-hidden />
              <span>
                <strong className="text-gray-900">En el Paso 3</strong> completas el test de personalidad y te inscribes al Dream
                Team. Junto con asistir a los 4 pasos, son los dos requisitos para completar el programa.
              </span>
            </div>
          </div>
          <dl className="divide-y divide-gray-100 border-y border-gray-100">
            <Dato label="Dónde" value={schedule.location_name ?? '—'} />
            <Dato label="Hora" value={[schedule.time, schedule.when].filter(Boolean).join(', ')} />
            <Dato label="Cuándo" value={capitalizar(`${schedule.cadence ?? schedule.frequency ?? 'Mensual'}, ${months}`)} />
          </dl>
        </div>
      </section>

      {/* La banda oscura "No lo hagas solo / Empieza aquí" se quitó el
          28-nov-2026: repetía el botón de arriba y era el bloque más de plantilla. */}

      {/* Footer */}
      <footer className="px-6 py-8 text-center text-sm text-gray-500 space-y-1 border-t border-gray-100">
        <p>{church} · {address}</p>
        <nav aria-label="Enlaces" className="flex flex-wrap justify-center gap-x-4">
          <Link href="/ayuda" className="inline-block py-2 underline hover:text-gray-700">Ayuda</Link>
          <Link href="/verificar" className="inline-block py-2 underline hover:text-gray-700">Verificar un certificado</Link>
          <Link href="/privacidad" className="inline-block py-2 underline hover:text-gray-700">Privacidad</Link>
        </nav>
      </footer>
    </main>
  );
}

const capitalizar = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Dato({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-3 py-3">
      <dt className="text-sm text-gray-500">{label}</dt>
      <dd className="text-sm font-medium text-gray-900">{value}</dd>
    </div>
  );
}
