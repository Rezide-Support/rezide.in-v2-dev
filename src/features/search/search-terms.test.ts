import { describe, expect, it } from "vitest";
import { addSearchTerm, searchTerms } from "./search-terms";

describe("searchTerms", () => {
  it("reads comma-separated terms from searchQuery, falling back to q", () => {
    expect(searchTerms(new URLSearchParams("searchQuery=Lodha,Oberoi&q=ignored"))).toEqual(["Lodha", "Oberoi"]);
    expect(searchTerms(new URLSearchParams("q=Lodha"))).toEqual(["Lodha"]);
    expect(searchTerms(new URLSearchParams("city=Mumbai"))).toEqual([]);
  });
});

describe("addSearchTerm", () => {
  it("adds a new term after the ones already applied", () => {
    expect(addSearchTerm(["Lodha"], "  Oberoi ")).toEqual({ terms: ["Lodha", "Oberoi"], status: "added" });
  });

  it("ignores a term already applied, in any letter case", () => {
    expect(addSearchTerm(["Lodha"], "LODHA")).toEqual({ terms: ["Lodha"], status: "duplicate" });
  });

  it("has no limit on how many terms are added", () => {
    let terms: string[] = [];
    for (const term of ["Lodha", "Oberoi", "Godrej", "Kalpataru", "Runwal", "Piramal"]) terms = addSearchTerm(terms, term).terms;
    expect(terms).toEqual(["Lodha", "Oberoi", "Godrej", "Kalpataru", "Runwal", "Piramal"]);
  });

  it("keeps commas out of a term, since they separate terms in the URL", () => {
    expect(addSearchTerm([], "Lodha, Worli")).toEqual({ terms: ["Lodha Worli"], status: "added" });
  });

  it("ignores blank input", () => {
    expect(addSearchTerm(["Lodha"], " , ")).toEqual({ terms: ["Lodha"], status: "empty" });
  });
});
