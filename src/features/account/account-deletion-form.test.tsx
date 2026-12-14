import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import AccountDeletionPage from "@/app/(site)/request/user/delete/page";

const base = "/v1/admin/user/user";
const send = `${base}/send/sms/otp/%2B919820012345`;
const verify = `${base}/verify/sms/1234?phone=%2B919820012345`;
const deletion = `${base}/request/user/delete`;
const json = (body: unknown, status = 200) => Response.json(body, { status });

afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, "", "/");
});

async function enterDetails(type: "user" | "broker" = "user", firm = "") {
  const user = userEvent.setup();
  window.history.replaceState(null, "", "/request/user/delete?email=url@example.com&mobile=111&firmname=Firm&fname=From&lname=URL");
  render(<AccountDeletionPage />);
  expect(screen.getByRole("heading", { name: "Account Deletion Request" })).toBeInTheDocument();
  const name = screen.getByRole("textbox", { name: "Name" });
  const mobile = screen.getByRole("textbox", { name: "Mobile" });
  const email = screen.getByRole("textbox", { name: "Email" });
  expect(name).toHaveValue("");
  expect(mobile).toHaveValue("");
  expect(email).toHaveValue("");
  expect(screen.queryByLabelText(/Firm name/)).not.toBeInTheDocument();
  await user.type(name, "Asha Rao");
  await user.type(mobile, "9820012345");
  await user.type(email, "asha@example.com");
  if (type === "broker") {
    const typePicker = screen.getByRole("combobox", { name: "Type" });
    typePicker.focus();
    await user.keyboard("{ArrowDown}");
    await user.click(await screen.findByRole("option", { name: "Broker" }));
    const input = screen.getByLabelText(/Firm name/);
    expect(input).toHaveValue("");
    if (firm) await user.type(input, firm);
  }
  await user.click(screen.getByRole("button", { name: "Submit" }));
  return user;
}

async function enterCode(user: ReturnType<typeof userEvent.setup>) {
  expect(await screen.findByRole("dialog", { name: "Verify details" })).toHaveAccessibleDescription(/\+919820012345/);
  for (let digit = 1; digit <= 4; digit++) {
    const box = screen.getByRole("textbox", { name: `Digit ${digit}` });
    expect(box).toHaveValue("");
    await user.type(box, String(digit));
  }
  await user.click(screen.getByRole("button", { name: "Verify" }));
}

describe("account deletion request", () => {
  it.each([
    ["user", ""],
    ["broker", ""],
    ["broker", "Example Realty"],
  ] as const)("submits a %s request with firm name %j only after verification", async (type, firm) => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json(type === "user" ? {} : { otp: "9999" }))
      .mockResolvedValueOnce(json({ success: true }))
      .mockResolvedValueOnce(json({ success: true }));
    const user = await enterDetails(type, firm);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await enterCode(user);
    expect(await screen.findByRole("dialog", { name: "Request successfully submitted!" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url, options]) => [url, options?.method ?? "GET"])).toEqual([
      [send, "GET"], [verify, "GET"], [deletion, "POST"],
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[2][1]?.body))).toEqual({
      name: "Asha Rao", mobile: "+919820012345", email: "asha@example.com", type, firm_name: firm,
    });
    await user.keyboard("{Escape}");
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveValue("");
    expect(screen.getByRole("combobox", { name: "Type" })).toHaveTextContent("Select");
  });

  it.each([500, 200])("shows a send failure when HTTP %s reports an unsuccessful send", async (status) => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(json({ success: false }, status));
    await enterDetails();
    expect(await screen.findByRole("alert")).toHaveTextContent("Unable to send the verification code");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the verification dialog open after an invalid OTP", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ otp: true }))
      .mockResolvedValueOnce(json({ error: "Invalid OTP" }, 400));
    await enterCode(await enterDetails());
    expect(await screen.findByRole("alert")).toHaveTextContent("Invalid OTP");
    expect(screen.getByRole("dialog", { name: "Verify details" })).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([send, verify]);
  });

  it("retains the payload when the deletion POST fails and retries the POST", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(json({ otp: true }))
      .mockResolvedValueOnce(json({ success: true }))
      .mockResolvedValueOnce(json({ error: "Please retry the request" }, 500))
      .mockResolvedValueOnce(json({ success: true }));
    const user = await enterDetails("broker", "Example Realty");
    await enterCode(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Please retry the request");
    expect(screen.queryByText("Request successfully submitted!")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry submission" }));
    expect(await screen.findByText("Request successfully submitted!")).toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([send, verify, deletion, deletion]);
    expect(fetchMock.mock.calls[3][1]?.body).toEqual(fetchMock.mock.calls[2][1]?.body);
  });
});
