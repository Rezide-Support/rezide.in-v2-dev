"use client";

import { lazy, Suspense, useRef, useSyncExternalStore, type ComponentProps } from "react";
import { ChevronDownIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNearViewport } from "@/lib/use-near-viewport";
import type { BrokerEnquiryForm } from "./broker-enquiry-form";

/*
 * The listing page's enquiry form. Its code (validation, form state and every country's dial code)
 * loads when the form is about to be seen, not with the page (performance audit PERF-56). Until then
 * a still picture of the empty form holds its place, so nothing moves when the form takes over.
 */
const Form = lazy(() => import("./broker-enquiry-form").then((m) => ({ default: m.BrokerEnquiryForm })));
type Props = ComponentProps<typeof BrokerEnquiryForm>;

const box = "flex h-10 w-full items-center rounded-[6px] border border-rez-smoke bg-white px-3 text-sm";
/** An input's hint: 16px on phones, as globals.css sets for inputs. */
const hint = "text-[#767a88] max-md:text-[16px]";

function EmptyForm({ defaultIntent }: Pick<Props, "defaultIntent">) {
  return (
    <div aria-busy="true">
      <span className="sr-only">Loading form</span>
      <div inert className="flex flex-col gap-4 [--spacing:0.25rem] [--text-sm:0.875rem]">
        <div className={box}><span className={hint}>Full name</span></div>
        <div className={`${box} gap-2.5 pl-1.5`}>
          <span className="flex h-8 shrink-0 items-center gap-2 rounded-full border-r border-input px-3 text-[15px] font-semibold">
            {/* eslint-disable-next-line @next/next/no-img-element -- a tiny local SVG */}
            <img src="/images/flags/in.svg" alt="" width={20} height={20} className="size-5 shrink-0" />
            +91
            <ChevronDownIcon className="size-4 text-muted-foreground" />
          </span>
          <span className={`min-w-0 flex-1 overflow-hidden whitespace-nowrap ${hint}`}>10-digit mobile number</span>
        </div>
        <div className={`${box} justify-between gap-1.5`}>
          <span className={defaultIntent ? "truncate" : "truncate text-muted-foreground"}>{defaultIntent || "Select interest"}</span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground" />
        </div>
        <Button type="button" variant="outline" className="mx-auto mt-3 h-9 rounded-[6px] px-6 text-xs">Submit</Button>
      </div>
    </div>
  );
}

const noSubscription = () => () => {};

export function LazyBrokerEnquiryForm(props: Props) {
  const place = useRef<HTMLDivElement>(null);
  const near = useNearViewport(place);
  // The server can't tell what is on screen, so it sends the empty form, and the browser starts from the same.
  const inBrowser = useSyncExternalStore(noSubscription, () => true, () => false);
  const empty = <EmptyForm defaultIntent={props.defaultIntent} />;
  return <div ref={place}>{inBrowser && near ? <Suspense fallback={empty}><Form {...props} /></Suspense> : empty}</div>;
}
