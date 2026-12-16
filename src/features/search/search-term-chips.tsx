import { Fragment } from "react";
import { RemovableChip } from "@/components/common/chip";

/** One removable chip per applied search term. */
export function SearchTermChips({ terms, onRemove, className }: { terms: string[]; onRemove: (term: string) => void; className?: string }) {
  return terms.map(term => (
    <RemovableChip size="sm" className={className} key={term} label={`“${term}”`} onRemove={() => onRemove(term)}>
      “{term}”
    </RemovableChip>
  ));
}

/** " matching “A”, “B” or “C”" for an empty state; nothing without terms. */
export function MatchingTerms({ terms }: { terms: string[] }) {
  if (!terms.length) return null;
  return <>
    {" "}matching{" "}
    {terms.map((term, index) => (
      <Fragment key={term}>
        {index === 0 ? "" : index === terms.length - 1 ? " or " : ", "}
        “<b className="text-black">{term}</b>”
      </Fragment>
    ))}
  </>;
}
