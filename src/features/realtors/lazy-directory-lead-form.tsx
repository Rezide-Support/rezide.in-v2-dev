"use client";

import dynamic from "next/dynamic";
import { FormLoading } from "@/components/common/form-loading";

/*
 * The realtor directory's contact and invitation form, for dialogs: its code and validation (zod)
 * load when the dialog first opens, or earlier when the visitor points at or focuses its button,
 * not with the /brokers page (performance audit PERF-25). Forms shown on the page itself (a firm's
 * or agent's profile) import directory-forms.tsx directly.
 */
const loadDirectoryForms = () => import("./directory-forms");

export const LazyDirectoryLeadForm = dynamic(() => loadDirectoryForms().then((m) => m.DirectoryLeadForm), { loading: () => <FormLoading /> });

/** Starts loading the form, so it is ready when its dialog opens. */
export const preloadDirectoryLeadForm = () => void loadDirectoryForms();
