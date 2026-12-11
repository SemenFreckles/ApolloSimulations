export const metadata = { title: "Slow down", robots: { index: false } };

/** Where an account lands when it writes faster than a person plausibly could. */
export default function SlowDown() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">Slow down a little</h1>
      <p className="mt-4 text-dim">That was a lot of changes in a short time, so the last one was not saved. Wait a minute, go back and try again.</p>
      <a href="/" className="btn mt-8">Back to the home page</a>
    </div>
  );
}
