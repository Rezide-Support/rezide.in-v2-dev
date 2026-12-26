"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import { FormLoading } from "@/components/common/form-loading";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { DeveloperContact } from "@/services/developers";
import type { Project } from "@/types/models";

/*
 * rezide.in's "Contact Builder" (About developer): the visitor leaves their details, which go
 * to the Rezide team as a lead, and is then shown the developer's contact details.
 *
 * The form (contact-builder-form.tsx) and its validation code (zod) load when the dialog first
 * opens, or earlier through preloadContactBuilder when the visitor points at or focuses the
 * button that opens it, not with every page that has a project card (performance audit PERF-25).
 */
const loadContactForm = () => import("./contact-builder-form");
const ContactForm = dynamic(() => loadContactForm().then((m) => m.ContactForm), { loading: () => <FormLoading className="h-96" /> });
/** Starts loading the form, so it is ready when the dialog opens. */
export const preloadContactBuilder = () => void loadContactForm();

function ContactDetails({ contact, fallbackName }: { contact: DeveloperContact; fallbackName: string }) {
  return (
    <div className="flex w-full flex-col gap-4 p-4">
      <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
        <p className="text-xs font-semibold tracking-wide text-gray-500 uppercase">Developer</p>
        <p className="text-lg font-semibold text-gray-900">{contact.name || fallbackName}</p>
        {contact.legalName && <p className="text-sm text-gray-500">{contact.legalName}</p>}
        {contact.description && <p className="mt-2 line-clamp-6 text-sm whitespace-pre-line text-gray-600">{contact.description}</p>}
        <div className="mt-3 flex flex-wrap gap-4 text-xs text-gray-500">
          {contact.cin && <span>CIN: {contact.cin}</span>}
          {contact.established && <span>Since {contact.established}</span>}
        </div>
      </div>

      <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
        <p className="text-base font-semibold text-gray-900">Contact details</p>
        <p className="text-sm text-gray-500">Reach out directly to the sponsor</p>
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          {contact.contacts.length > 0 ? (
            contact.contacts.map((c, i) => (
              <div key={`${c.phone ?? c.email}-${i}`} className="flex flex-col gap-2 rounded-2xl border border-gray-200 bg-gray-50 p-4">
                <p className="text-sm font-semibold text-gray-900">{c.name || "Representative"}</p>
                {c.phone && (
                  <a href={`tel:${c.phone}`} className="text-base font-bold text-black">
                    {c.phone}
                  </a>
                )}
                {c.email && (
                  <a href={`mailto:${c.email}`} className="text-xs break-all text-gray-500 underline underline-offset-2">
                    {c.email}
                  </a>
                )}
              </div>
            ))
          ) : (
            <p className="text-sm text-gray-500 md:col-span-2">Contact details not available for this developer.</p>
          )}
        </div>
      </div>

      {contact.office && (
        <div className="rounded-3xl border border-gray-200 bg-white p-4 shadow-sm">
          <p className="text-base font-semibold text-gray-900">Primary office</p>
          <div className="mt-2 text-sm text-gray-600">
            {contact.office.type && <p className="text-xs tracking-wide text-gray-500 uppercase">{contact.office.type}</p>}
            {contact.office.lines.map((l) => (
              <p key={l}>{l}</p>
            ))}
            {contact.office.place && <p>{contact.office.place}</p>}
          </div>
        </div>
      )}

      <DialogClose asChild>
        <Button type="button" variant="outline" className="w-full rounded-2xl border-gray-300">
          Close
        </Button>
      </DialogClose>
    </div>
  );
}

export function ContactBuilderDialog({
  open,
  onOpenChange,
  project,
  developerName,
  developerId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  project: Project;
  developerName: string;
  developerId?: string;
}) {
  const [contact, setContact] = useState<DeveloperContact | null>(null);
  // Each opening starts at the form, as on rezide.in.
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setContact(null);
  }
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-32px)] w-full overflow-y-auto max-sm:overflow-hidden max-sm:px-2 max-sm:pt-12 max-sm:pb-3 max-sm:[&>[data-slot=dialog-close]]:top-2 max-sm:[&>[data-slot=dialog-close]]:right-3 max-sm:[&>[data-slot=dialog-close]]:border-0 max-sm:[&>[data-slot=dialog-close]]:shadow-none max-sm:[&>[data-slot=dialog-close]_svg]:size-3.5 sm:max-w-[1200px] md:rounded-2xl">
        <DialogTitle className="sr-only">Contact {developerName}</DialogTitle>
        <DialogDescription className="sr-only">
          {contact ? `${developerName}'s contact details.` : "Fill in your details to get the developer's contact details."}
        </DialogDescription>
        <div className="min-h-0 max-sm:max-h-[calc(100dvh-32px-3.75rem)] max-sm:overflow-y-auto max-sm:overscroll-contain max-sm:px-4 max-sm:[scrollbar-color:#e1e1e6_transparent] max-sm:[scrollbar-width:thin] sm:contents">
          {contact ? (
            <ContactDetails contact={contact} fallbackName={developerName} />
          ) : (
            <ContactForm project={project} developerName={developerName} developerId={developerId} onContact={setContact} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
