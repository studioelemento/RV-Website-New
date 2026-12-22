"use client";

import type { ReactNode } from "react";
import { trackGaEvent } from "@/lib/analytics";

export function ProductSelectTracker({
  productSlug,
  productName,
  price,
  children,
}: {
  productSlug: string;
  productName: string;
  price: number | null;
  children: ReactNode;
}) {
  return (
    <div
      style={{ display: "contents" }}
      onClickCapture={() => {
        trackGaEvent("selectItem", "select_item", {
          item_list_name: "Catalogue",
          items: [{ item_id: productSlug, item_name: productName, price: price ?? 0 }],
        });
      }}
    >
      {children}
    </div>
  );
}
