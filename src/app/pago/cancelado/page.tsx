import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pago cancelado · Voone",
  robots: { index: false, follow: false },
};

export default function PaymentCancelledPage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-4 px-5 text-center">
      <h1 className="text-3xl font-semibold text-[#35241f]">No se ha realizado ningún cobro</h1>
      <p className="text-[#6f5b52]">
        Has cancelado el pago antes de terminar. Puedes volver al enlace que te envió Voone y retomarlo cuando quieras.
      </p>
    </main>
  );
}
