import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-md py-24 text-center">
      <p className="text-sm uppercase tracking-widest text-sun">404</p>
      <h1 className="mt-3 text-3xl font-semibold tracking-tight">Lost in space</h1>
      <p className="mt-3 text-dim">That page doesn&apos;t exist, or isn&apos;t available to you.</p>
      <Link href="/" className="btn btn-primary mt-8">Back to the home page</Link>
    </div>
  );
}
