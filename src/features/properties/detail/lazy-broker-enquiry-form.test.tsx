import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LazyBrokerEnquiryForm } from "./lazy-broker-enquiry-form";

const form = vi.hoisted(() => ({ loaded: false }));
vi.mock("./broker-enquiry-form", () => {
  form.loaded = true;
  return { BrokerEnquiryForm: ({ defaultIntent }: { defaultIntent?: string }) => <form aria-label="Enquiry">{defaultIntent}</form> };
});

describe("the listing page's enquiry form (performance audit PERF-56)", () => {
  const original = globalThis.IntersectionObserver;
  let reveal: (() => void) | undefined;
  beforeEach(() => {
    reveal = undefined;
    globalThis.IntersectionObserver = class {
      constructor(private callback: IntersectionObserverCallback) {}
      observe() {
        reveal = () => this.callback([{ isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      disconnect() {}
    } as unknown as typeof IntersectionObserver;
  });
  afterEach(() => {
    globalThis.IntersectionObserver = original;
  });

  it("holds the form's place, and loads its code only once it is about to be seen", async () => {
    render(<LazyBrokerEnquiryForm defaultIntent="Please contact me" />);
    await act(async () => {});
    expect(screen.getByText("Loading form")).toBeInTheDocument();
    expect(screen.getByText("Please contact me")).toBeInTheDocument();
    expect(form.loaded).toBe(false);

    await act(async () => reveal?.());
    expect(await screen.findByRole("form", { name: "Enquiry" })).toHaveTextContent("Please contact me");
    expect(screen.queryByText("Loading form")).toBeNull();
  });

  it("sends the same placeholder from the server, where nothing can be seen yet", () => {
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
    expect(renderToString(<LazyBrokerEnquiryForm />)).toContain("Loading form");
  });

  it("loads at once where the browser can't tell (no IntersectionObserver)", async () => {
    globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;
    render(<LazyBrokerEnquiryForm />);
    expect(await screen.findByRole("form", { name: "Enquiry" })).toBeInTheDocument();
  });
});
