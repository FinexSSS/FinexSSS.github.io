import type { Media } from "@/content/projects";

/** A real screenshot, or a real excerpt of output or code, with its caption. */
export default function MediaBlock({ media, thumb = false }: { media: Media; thumb?: boolean }) {
  return (
    <figure>
      {media.kind === "image" ? (
        // A static export serves images as they are, so a plain <img> is the honest choice.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={media.src}
          width={media.width}
          height={media.height}
          alt={media.alt}
          loading="lazy"
          decoding="async"
          className={`w-full border border-rule bg-panel ${thumb ? "aspect-[16/10] object-cover object-top" : ""}`}
        />
      ) : (
        <pre
          className={`overflow-x-auto border border-rule bg-panel p-4 font-mono leading-[1.7] text-text ${
            thumb ? "text-[11.5px]" : "text-[13px]"
          }`}
        >
          {media.text}
        </pre>
      )}
      <figcaption className="mt-2 font-mono text-[12px] leading-snug text-faint">{media.caption}</figcaption>
    </figure>
  );
}
