import { describe, expect, it } from "vitest";
import { getServerNowDate, isLicenseActive, type WorkspaceLicense } from "@/types/database";

const baseLicense: WorkspaceLicense = {
  id: "lic-1",
  workspace_id: "ws-1",
  product_code: "melhorano_annual",
  amount_cents: 4990,
  status: "active",
  valid_from: "2027-01-01T00:00:00.000Z",
  valid_until: "2028-01-01T00:00:00.000Z",
  purchased_at: "2027-01-01T00:00:00.000Z",
  activated_at: "2027-01-01T00:00:00.000Z",
  payment_provider: "asaas",
  provider_transaction_id: "tx-1",
};

describe("Workspace license rules", () => {
  it("returns true when status is active and current date is within validity window", () => {
    expect(isLicenseActive(baseLicense, new Date("2027-06-15T12:00:00.000Z"))).toBe(true);
  });

  it("returns false when license is expired", () => {
    expect(isLicenseActive(baseLicense, new Date("2028-01-01T00:00:00.000Z"))).toBe(false);
  });

  it("returns false when status is pending or canceled", () => {
    expect(isLicenseActive({ ...baseLicense, status: "pending" }, new Date("2027-06-15T12:00:00.000Z"))).toBe(false);
    expect(isLicenseActive({ ...baseLicense, status: "canceled" }, new Date("2027-06-15T12:00:00.000Z"))).toBe(false);
  });

  it("returns false when license is null", () => {
    expect(isLicenseActive(null)).toBe(false);
  });

  it("rejects license not yet started and accepts when server clock offset advances", () => {
    const serverValidFrom = "2026-12-30T02:54:35.000Z";
    const license = {
      ...baseLicense,
      valid_from: serverValidFrom,
      valid_until: "2027-12-30T02:54:35.000Z",
    };
    const browserBehindMs = new Date("2026-12-30T02:54:00.000Z").getTime();
    expect(isLicenseActive(license, new Date(browserBehindMs))).toBe(false);
    expect(isLicenseActive(license, getServerNowDate(35_000, browserBehindMs))).toBe(true);
    // Fail-closed when server clock is unavailable (null)
    expect(isLicenseActive(license, getServerNowDate(null, browserBehindMs))).toBe(false);
  });
});
