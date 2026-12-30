import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { PROJECTS } from "@/mocks/fixtures/projects";
import { ContactForm } from "./contact-builder-form";

it("warns only when an extra mobile digit is attempted", async () => {
  const user = userEvent.setup();
  render(<ContactForm project={PROJECTS[0]} developerName="Developer" onContact={vi.fn()} />);
  const mobile = screen.getByRole("textbox", { name: "Mobile number" });
  const warning = "Mobile number cannot exceed 10 digits.";
  await user.type(mobile, "9876543210");
  expect(screen.queryByText(warning)).toBeNull();
  await user.keyboard("1");
  expect(mobile).toHaveValue("9876543210");
  expect(screen.getByText(warning)).toBeVisible();
  await user.keyboard("{Backspace}");
  expect(screen.queryByText(warning)).toBeNull();
  await user.clear(mobile);
  await user.paste("98765 432101");
  expect(mobile).toHaveValue("9876543210");
  expect(screen.getByText(warning)).toBeVisible();
});

it("limits the project contact name to 60 characters when pasting and typing", async () => {
  const user = userEvent.setup();
  render(<ContactForm project={PROJECTS[0]} developerName="Developer" onContact={vi.fn()} />);
  const name = screen.getByRole("textbox", { name: "Name" });
  await user.click(name);
  await user.paste("A".repeat(61));
  expect(name).toHaveValue("A".repeat(60));
  await user.keyboard("B");
  expect(name).toHaveValue("A".repeat(60));
  expect(screen.getByText("Name cannot exceed 60 characters.")).toBeVisible();
  await user.keyboard("{Backspace}");
  expect(screen.queryByText("Name cannot exceed 60 characters.")).toBeNull();
});
