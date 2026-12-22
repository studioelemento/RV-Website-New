"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Package, X, ZoomIn } from "lucide-react";
import { useRef, useState } from "react";
import { IconButton } from "@/components/ui/actions";
import type { CatalogueMedia } from "@/lib/catalogue-product";

type ProductGalleryProps = {
  productName: string;
  images: CatalogueMedia[];
  selectedImageUrl: string | null;
  onSelectImage: (url: string) => void;
};

export function ProductGallery({ productName, images, selectedImageUrl, onSelectImage }: ProductGalleryProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const rawIndex = selectedImageUrl ? images.findIndex(img => img.url === selectedImageUrl) : 0;
  const selectedIndex = rawIndex >= 0 ? rawIndex : 0;

  function openLightbox() {
    if (!images.length) return;
    setLightboxOpen(true);
    dialogRef.current?.showModal();
  }

  function closeLightbox() {
    dialogRef.current?.close();
    setLightboxOpen(false);
    triggerRef.current?.focus();
  }

  function step(delta: number) {
    if (images.length <= 1) return;
    const nextIndex = (selectedIndex + delta + images.length) % images.length;
    onSelectImage(images[nextIndex].url);
  }

  if (!images.length) {
    return (
      <div className="pdp-gallery">
        <div className="pdp-gallery-empty" role="img" aria-label={`${productName} photograph unavailable`}>
          <Package size={36} strokeWidth={1.5} aria-hidden="true" />
          <p>Product photograph unavailable</p>
        </div>
      </div>
    );
  }

  const current = images[selectedIndex] ?? images[0];
  const hasMultiple = images.length > 1;

  return (
    <div className="pdp-gallery" data-has-thumbs={hasMultiple || undefined}>
      {hasMultiple && (
        <ul className="pdp-gallery-thumbs" role="list" aria-label="Product image thumbnails">
          {images.map((image, index) => {
            const active = index === selectedIndex;
            return (
              <li key={image.url}>
                <button
                  type="button"
                  className="pdp-gallery-thumb"
                  aria-current={active ? "true" : undefined}
                  aria-label={`Show image ${index + 1} of ${images.length}: ${image.alt || productName}`}
                  onClick={() => onSelectImage(image.url)}
                >
                  <Image
                    src={image.url}
                    alt=""
                    fill
                    sizes="80px"
                    unoptimized={image.url.startsWith("https:")}
                  />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="pdp-gallery-stage">
        <button
          ref={triggerRef}
          type="button"
          className="pdp-gallery-zoom-trigger"
          onClick={openLightbox}
          aria-label={`View larger photograph of ${current.alt || productName}`}
        >
          <Image
            src={current.url}
            alt={current.alt || productName}
            fill
            preload
            sizes="(min-width: 1280px) 580px, (min-width: 1024px) 45vw, 92vw"
            unoptimized={current.url.startsWith("https:")}
          />
          <span className="pdp-gallery-zoom-hint" aria-hidden="true">
            <ZoomIn size={15} />
            <span>Zoom</span>
          </span>
        </button>
      </div>

      <dialog
        ref={dialogRef}
        className="pdp-lightbox"
        aria-label={`${productName} image viewer`}
        onClose={() => {
          setLightboxOpen(false);
          triggerRef.current?.focus();
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) closeLightbox();
        }}
        onKeyDown={(event) => {
          if (!lightboxOpen) return;
          if (event.key === "ArrowRight") {
            event.preventDefault();
            step(1);
          } else if (event.key === "ArrowLeft") {
            event.preventDefault();
            step(-1);
          }
        }}
      >
        <div className="pdp-lightbox-frame">
          <div className="pdp-lightbox-bar">
            <p className="pdp-lightbox-caption">
              {current.alt || productName}
              {hasMultiple && <span> ({selectedIndex + 1} of {images.length})</span>}
            </p>
            <IconButton label="Close image viewer" onClick={closeLightbox} autoFocus>
              <X size={22} aria-hidden="true" />
            </IconButton>
          </div>
          <div className="pdp-lightbox-media">
            {hasMultiple && (
              <IconButton label="Previous image" className="pdp-lightbox-nav pdp-lightbox-nav--prev" onClick={() => step(-1)}>
                <ChevronLeft size={22} aria-hidden="true" />
              </IconButton>
            )}
            <div className="pdp-lightbox-image-wrap">
              <Image
                src={current.url}
                alt={current.alt || productName}
                fill
                sizes="90vw"
                unoptimized={current.url.startsWith("https:")}
              />
            </div>
            {hasMultiple && (
              <IconButton label="Next image" className="pdp-lightbox-nav pdp-lightbox-nav--next" onClick={() => step(1)}>
                <ChevronRight size={22} aria-hidden="true" />
              </IconButton>
            )}
          </div>
        </div>
      </dialog>
    </div>
  );
}
