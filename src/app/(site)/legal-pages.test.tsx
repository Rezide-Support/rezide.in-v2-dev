import { render } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import PrivacyPolicyPage from "./privacy-policy/page";
import TermsConditionsPage from "./terms-conditions/page";

afterEach(() => vi.restoreAllMocks());

/* A browser corrects tags that can't sit inside each other, such as a list in a
   paragraph. React then finds a different page and draws it a second time. */
describe("legal pages", () => {
  it.each([
    ["Terms & Conditions", TermsConditionsPage],
    ["Privacy Policy", PrivacyPolicyPage],
  ])("%s reads the same in the browser as the server sent it", (_, Page) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fromServer = document.createElement("div");
    fromServer.innerHTML = renderToStaticMarkup(<Page />);

    const { container } = render(<Page />);

    expect(fromServer.innerHTML).toBe(container.innerHTML);
  });
});
