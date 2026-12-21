import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { BoardStore } from "../../data/jobs";
import type { CvVersion } from "../../data/cv-files";
import { cvThumbnail } from "../../data/cv-thumbnail";
import { LogoLoader } from "../animations/logo-loader";

export function CvPreview({ cv, store }: { cv: CvVersion; store: BoardStore }) {
  const frame = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!cv.hasFile || !frame.current) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "150px" });
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, [cv.hasFile]);
  const preview = useQuery({
    queryKey: ["cv-preview", store.scope, cv.id],
    enabled: visible && cv.hasFile,
    queryFn: ({ signal }) => cvThumbnail(store, cv.id, signal),
    staleTime: Infinity,
    gcTime: 120_000,
    retry: false,
  });
  if (!cv.hasFile) return null;
  return (
    <div ref={frame} className="pointer-events-none mx-auto mt-auto h-32 w-[86%] overflow-hidden rounded-t-md @xl:h-40">
      {preview.data?.src ? (
        <img src={preview.data.src} alt={"Preview of " + cv.name} className="block h-full w-full rounded-t-md object-cover object-top" />
      ) : preview.data?.message || preview.isError ? (
        <div className="grid h-full place-items-center rounded-t-md bg-card/55 px-3 text-sm text-foreground">
          {preview.data?.message ?? "Preview unavailable"}
        </div>
      ) : (
        <div className="h-full rounded-t-md bg-card/55">
          <LogoLoader placement="inline" label="Loading preview" />
        </div>
      )}
    </div>
  );
}
