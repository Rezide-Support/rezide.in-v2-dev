"use client";

import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { useOpenSignIn } from "@/features/auth/sign-in-modal";
import { getPublicListingFile, PublicFileError } from "@/services/public-listing-files";
import { useSession } from "@/stores/session";
import { toast } from "sonner";

const NO_BROCHURE_MESSAGE = "There's no brochure for this project yet.";

export function ProjectBrochureButton({ projectId, brochureId, icon, ...props }: {
  projectId: string;
  brochureId?: string | null;
  icon?: ReactNode;
} & Pick<ComponentProps<typeof Button>, "variant" | "size" | "className">) {
  const { status } = useSession();
  const openSignIn = useOpenSignIn();
  const [preparing, setPreparing] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const pending = useRef<AbortController | null>(null);
  useEffect(() => () => pending.current?.abort(), []);

  // As rezide.in: the button always shows; a project without a brochure says so when clicked
  // (signed in), without asking the server for a file it doesn't have.
  async function download() {
    if (status !== "authenticated") { openSignIn(); return; }
    if (!brochureId || unavailable) { toast.info(NO_BROCHURE_MESSAGE); return; }
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setPreparing(true);
    try {
      const file = await getPublicListingFile("project-brochure", [projectId], controller.signal);
      if (controller.signal.aborted) return;
      // Let the browser download directly; do not buffer the PDF in JavaScript.
      const link = document.createElement("a");
      link.href = file.downloadUrl;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof PublicFileError && error.code === "NO_BROCHURE") {
          setUnavailable(true);
          toast.info(NO_BROCHURE_MESSAGE);
        } else {
          toast.error(error instanceof Error ? error.message : "Something went wrong. Please try again.");
        }
      }
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setPreparing(false);
    }
  }
  return <Button {...props} disabled={preparing} onClick={download}>{icon}{preparing ? "Preparing…" : "Brochure"}</Button>;
}
