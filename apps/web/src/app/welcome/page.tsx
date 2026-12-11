import { redirect } from "next/navigation";
import { WelcomeStep } from "@/components/WelcomeStep";
import { getViewer } from "@/lib/session";

export const metadata = { title: "Welcome" };

export default async function Welcome() {
  const viewer = await getViewer();
  if (!viewer) redirect("/signin");
  if (!viewer.needsOnboarding) redirect("/");
  return <WelcomeStep viewer={viewer} />;
}
