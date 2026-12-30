import { expect, it } from "vitest";
import { matchesDirectoryPerson } from "./directory-filtering";

const person = { id: "1", name: "Alex", photo: "", languages: ["English"], specializations: ["Lease"] };
const filters = { broker: [] as string[], gender: "Not specified" as const, language: "", specializations: [] as string[] };

it("includes every salutation when gender is not specified", () => {
  for (const salutation of ["Mr.", "Ms.", undefined]) {
    expect(matchesDirectoryPerson({ ...person, salutation }, "", { ...filters, specializations: [] })).toBe(true);
  }
});

it("still applies language, specialization and explicit gender filters", () => {
  expect(matchesDirectoryPerson(person, "", { ...filters, language: "Hindi", specializations: [] })).toBe(false);
  expect(matchesDirectoryPerson(person, "", { ...filters, specializations: ["Bank Auctions"] })).toBe(false);
  expect(matchesDirectoryPerson({ ...person, salutation: "Mr." }, "", { broker: [], gender: "Female", language: "", specializations: [] })).toBe(false);
});
