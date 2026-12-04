import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pago recibido · Voone",
  robots: { index: false, follow: false },
};

export default function PaymentSuccessPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-3xl font-semibold text-[#35241f]">Pago recibido</h1>
      <p className="text-[#6f5b52]">
        Gracias. Tu suscripción de Voone está activa. Recibirás la factura por correo desde Stripe, y el equipo de Voone te avisará cuando tu programa esté listo para activarse.
      </p>
      <a href="/dashboard" className="rounded-full bg-[#35241f] px-5 py-3 text-sm font-semibold text-white hover:bg-[#4a332c]">
        Ir a mi panel
      </a>
    </main>
  );
}
