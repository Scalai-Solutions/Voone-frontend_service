import Link from "next/link";
import { redirect } from "next/navigation";

import { ReviewFeedbackList } from "@/components/dashboard/review-feedback-list";
import { PERMISSIONS, getCurrentSession, hasPermission } from "@/lib/auth";

/**
 * Opiniones: the clinic's ratings from the review request's rating page. Same permission as
 * Comunicaciones, where the page is switched on; the backend checks it again.
 */
export default async function ReviewsPage() {
  const session = await getCurrentSession();

  if (!session) {
    redirect("/login");
  }

  // Said, not hidden: the menu already leaves the entry out for them, so this is reached by a
  // bookmark or a typed address.
  if (!hasPermission(session, PERMISSIONS.notificationsSend)) {
    return (
      <div className="mx-auto max-w-xl rounded-lg border border-border bg-background/70 p-8 text-center">
        <h1 className="text-lg font-semibold">No tienes permiso para Opiniones</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tu cuenta no puede ver las valoraciones de los clientes. Pide a la persona responsable
          de tu centro que te dé el permiso de Comunicaciones en Ajustes.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex h-10 items-center rounded-xl border border-border px-4 text-sm font-semibold hover:bg-secondary/70"
        >
          Volver al inicio
        </Link>
      </div>
    );
  }

  return (
    <ReviewFeedbackList
      clinicId={session.clinicId}
      canOpenMembers={hasPermission(session, PERMISSIONS.membersManage)}
    />
  );
}
