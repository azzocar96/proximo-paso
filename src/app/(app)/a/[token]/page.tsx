import { CheckIn } from './checkin';

export const metadata = { title: 'Marcar asistencia' };
export default async function TokenPage(props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-extrabold">Marcar asistencia</h1>
      <CheckIn token={params.token} />
    </div>
  );
}
