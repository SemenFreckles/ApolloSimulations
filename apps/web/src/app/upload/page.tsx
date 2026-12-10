import { requireViewer } from "@/lib/session";
import { UploadClient } from "./UploadClient";

export const metadata = { title: "Upload a game" };

export default async function UploadPage() {
  await requireViewer();
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="mb-8 text-3xl font-semibold tracking-tight">Upload a game</h1>
      <UploadClient />
    </div>
  );
}
