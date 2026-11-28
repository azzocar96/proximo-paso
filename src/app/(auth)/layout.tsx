export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    // Crítica visual del 28-nov-2026: en el teléfono el formulario va directo
    // sobre el fondo (una tarjeta a 390 px solo resta ancho y suma un borde);
    // desde 640 px vuelve la tarjeta sobre el fondo de marca.
    <main className="min-h-screen flex items-start sm:items-center justify-center px-5 sm:px-4 py-8 sm:py-10 bg-white sm:bg-gradient-to-b sm:from-brand-50 sm:to-white">
      <div className="w-full max-w-md">
        <div className="text-center mb-6">
          {/* Logo real de la iglesia */}
          <img src="/logo.png" alt="Próximo Paso" className="h-12 w-auto mx-auto" />
        </div>
        <div className="sm:bg-white sm:rounded-xl sm:border sm:border-gray-200/80 sm:p-5 sm:shadow-[0_1px_2px_rgb(0_0_0/0.04)]">{children}</div>
      </div>
    </main>
  );
}
