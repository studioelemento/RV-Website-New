"use client";

import { Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

type ArticleVideoEmbedProps = {
  src: string;
  title: string;
};

export function ArticleVideoEmbed({ src, title }: ArticleVideoEmbedProps) {
  const [loaded, setLoaded] = useState(false);

  let providerLabel = "External Video";
  try {
    const parsed = new URL(src);
    if (parsed.hostname === "www.youtube-nocookie.com") {
      providerLabel = "YouTube (Privacy-Enhanced)";
    } else if (parsed.hostname === "player.vimeo.com") {
      providerLabel = "Vimeo";
    }
  } catch {
    return null;
  }

  return (
    <div className="article-video-frame">
      {loaded ? (
        <iframe
          src={src}
          title={title}
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
        />
      ) : (
        <div className="article-video-placeholder">
          <span className="article-video-provider">{providerLabel}</span>
          <p className="article-video-title">{title}</p>
          <button
            type="button"
            className="article-video-trigger"
            onClick={() => setLoaded(true)}
          >
            <Play size={16} aria-hidden="true" /> Load embedded video
          </button>
          <p className="article-video-privacy-note">
            Loading connects to the external video provider. See our{" "}
            <Link href="/privacy-policy#third-party-embeds" className="rv-text-link">
              Privacy Policy
            </Link>
            .
          </p>
        </div>
      )}
    </div>
  );
}
