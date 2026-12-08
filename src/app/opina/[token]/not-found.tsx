/**
 * An unknown or malformed rating link, or one whose clinic is no longer active. Deliberately says
 * nothing about which, so the page cannot be used to probe for links.
 */
export default function RatingLinkNotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-[#f5efe7] px-6 text-center text-[#22201e]">
      <p className="voone-kicker">Voone</p>
      <h1 className="mt-3 font-serif text-2xl">Este enlace no es válido</h1>
      <p className="mt-3 max-w-sm text-sm text-[#7d746b]">
        Comprueba que has abierto el enlace completo del mensaje de tu tarjeta.
      </p>
    </main>
  );
}
