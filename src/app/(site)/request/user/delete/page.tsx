import type { Metadata } from "next";
import { AccountDeletionForm } from "@/features/account/account-deletion-form";

export const metadata: Metadata = { title: "Account Deletion Request" };

export default function AccountDeletionPage() {
  return (
    <section className="mx-auto w-full px-4 pt-4 pb-8">
      <h1 className="mb-8 text-center text-xl font-semibold sm:mb-10 sm:text-2xl">Account Deletion Request</h1>
      <AccountDeletionForm />
    </section>
  );
}
