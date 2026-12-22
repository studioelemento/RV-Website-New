"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { BusinessDivisionKey } from "@shared/articles";
import { buildInsightsHref } from "@/lib/article-utils";

type InsightsSearchProps = {
  initialQuery: string;
  activeCategory: string | null;
  activeTag: string | null;
  activeBusiness: BusinessDivisionKey | null;
};

export function InsightsSearch({
  initialQuery,
  activeCategory,
  activeTag,
  activeBusiness,
}: InsightsSearchProps) {
  const router = useRouter();
  const [query, setQuery] = useState(initialQuery);
  const [isPending, startTransition] = useTransition();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    if (query.trim() === initialQuery.trim()) return;

    const timer = setTimeout(() => {
      const target = buildInsightsHref({
        category: activeCategory,
        tag: activeTag,
        business: activeBusiness,
        q: query,
        page: 1,
      });
      startTransition(() => {
        router.replace(target, { scroll: false });
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [query, initialQuery, activeCategory, activeTag, activeBusiness, router]);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = buildInsightsHref({
      category: activeCategory,
      tag: activeTag,
      business: activeBusiness,
      q: query,
      page: 1,
    });
    startTransition(() => {
      router.push(target, { scroll: false });
    });
  }

  function handleClear() {
    setQuery("");
    const target = buildInsightsHref({
      category: activeCategory,
      tag: activeTag,
      business: activeBusiness,
      q: null,
      page: 1,
    });
    startTransition(() => {
      router.push(target, { scroll: false });
    });
  }

  return (
    <form
      role="search"
      aria-label="Search insights"
      className="insights-search-form"
      onSubmit={handleSubmit}
      data-pending={isPending ? "true" : undefined}
    >
      <label htmlFor="insights-search-input" className="sr-only">
        Search insights by title, excerpt, category or tag
      </label>
      <Search size={17} className="insights-search-icon" aria-hidden="true" />
      <input
        id="insights-search-input"
        type="search"
        name="q"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Search insights..."
        maxLength={80}
        className="insights-search-input"
        autoComplete="off"
      />
      {query && (
        <button
          type="button"
          className="insights-search-clear"
          onClick={handleClear}
          aria-label="Clear search"
        >
          <X size={15} aria-hidden="true" />
        </button>
      )}
    </form>
  );
}
