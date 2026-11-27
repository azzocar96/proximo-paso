import { CheckIn } from './checkin';

export const metadata = { title: 'Marcar asistencia' };
export default function TokenPage({ params }: { params: { token: string } }) {
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Marcar asistencia</h1>
      <CheckIn token={params.token} />
    </div>
  );
}
