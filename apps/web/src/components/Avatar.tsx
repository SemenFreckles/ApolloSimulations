import { mediaUrl } from "@/lib/format";

export function Avatar({ name, src, size = 40 }: { name: string; src?: string | null; size?: number }) {
  const url = mediaUrl(src);
  const style = { width: size, height: size, fontSize: size * 0.42 };
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" width={size} height={size} loading="lazy" decoding="async" style={style} className="shrink-0 rounded-full object-cover" />
  ) : (
    <span style={style} className="grid shrink-0 place-items-center rounded-full bg-gradient-to-br from-sun/80 to-[#7c5cff] font-semibold text-black" aria-hidden>
      {name.charAt(0).toUpperCase()}
    </span>
  );
}
