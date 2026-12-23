"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Animate presentation without intercepting navigation or remounting form state. */
export function SiteMotion() {
  const pathname = usePathname();
  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduced.matches) return;
    const main = document.querySelector("#main-content, .co-main");
    const mobile = window.matchMedia("(max-width: 48rem)").matches;
    const animation = main?.animate(
      mobile
        ? [{ opacity: .35, translate: "0 14px" }, { opacity: 1, translate: "0 0" }]
        : [{ opacity: .65 }, { opacity: 1 }],
      { duration: mobile ? 320 : 240, easing: "cubic-bezier(.22,.8,.25,1)" },
    );
    const stop = () => { if (reduced.matches) animation?.cancel(); };
    reduced.addEventListener("change", stop);
    return () => { animation?.cancel(); reduced.removeEventListener("change", stop); };
  }, [pathname]);
  return null;
}
