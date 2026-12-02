"use client";

import { useRef, useState } from "react";
import { CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useOpenSignIn } from "@/features/auth/sign-in-modal";
import { useSession } from "@/stores/session";
import { sendQuickListingOffer } from "@/services/mutations";
import type { Property } from "@/types/models";

/** Shared by both detail-page buttons; signing in never submits an enquiry automatically. */
export function useMakeOffer(property?: Property) {
  const { session, status } = useSession();
  const openSignIn = useOpenSignIn();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const submit = async () => {
    if (busy.current) return;
    if (status !== "authenticated" || !session) { openSignIn(); return; }
    if (!property?.id || !property.contactPersonId || !property.realtorFirmId) {
      toast.error("Broker details are unavailable right now. Please try again."); return;
    }
    if (!session.user.phone?.trim()) {
      toast.error("Add a phone number to your profile to continue."); return;
    }
    busy.current = true;
    setPending(true);
    try {
      const reference = property.enquiryReference || property.title.trim();
      const result = await sendQuickListingOffer({
        name: `${session.user.firstName ?? ""} ${session.user.lastName ?? ""}`.trim() || "Rezide User",
        phone: session.user.phone,
        firmId: property.realtorFirmId,
        brokerId: property.contactPersonId,
        listingId: property.id,
        enquiryType: `I want to make an offer${reference ? ` for ${reference}` : ""}`,
      });
      const text = result.message?.trim() || "Your request has been submitted.";
      setMessage(text);
      toast.success(text);
    } catch {
      toast.error("Unable to submit your request. Please try again.");
    } finally {
      busy.current = false;
      setPending(false);
    }
  };
  return { pending, submit, message, dismiss: () => setMessage(null) };
}

export type MakeOfferAction = ReturnType<typeof useMakeOffer>;

export function OfferConfirmation({ action }: { action: MakeOfferAction }) {
  return <Dialog open={action.message !== null} onOpenChange={open => { if (!open) action.dismiss(); }}>
    <DialogContent className="sm:max-w-[420px]">
      <DialogTitle className="text-center">Offer submitted</DialogTitle>
      <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-green-50"><CheckCircle2 className="size-10 text-green-600" /></span>
      <DialogDescription className="text-center">{action.message}</DialogDescription>
      <Button className="w-full" onClick={action.dismiss}>OK</Button>
    </DialogContent>
  </Dialog>;
}
