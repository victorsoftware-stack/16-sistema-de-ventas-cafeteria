import { redirect } from "next/navigation";
import { listProducts } from "@/application/services/product-service";
import { getCurrentShift } from "@/application/services/shift-service";
import { PosWorkspace } from "@/components/PosWorkspace";
import { getServerSession } from "@/infrastructure/security/session";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getServerSession();
  if (!session) {
    redirect("/login");
  }

  const [products, currentShift] = await Promise.all([
    listProducts({ includeInactive: false }),
    getCurrentShift(),
  ]);

  return (
    <PosWorkspace
      user={session}
      initialProducts={products}
      initialShift={currentShift}
    />
  );
}
