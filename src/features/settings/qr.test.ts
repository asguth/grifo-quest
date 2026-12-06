// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { qrSrc } from "./AccountSecurity";

describe("qrSrc", () => {
  it("codifica o SVG cru do Supabase", () => {
    const out = qrSrc('data:image/svg+xml;utf-8,<svg fill="#000"><path d="M0 0"/></svg>');
    expect(out.startsWith("data:image/svg+xml;charset=utf-8,%3Csvg")).toBe(true);
    expect(out).not.toContain("#");
    expect(decodeURIComponent(out.split(",")[1])).toBe('<svg fill="#000"><path d="M0 0"/></svg>');
  });
  it("deixa base64 como está", () => {
    expect(qrSrc("data:image/svg+xml;base64,PHN2Zz4=")).toBe("data:image/svg+xml;base64,PHN2Zz4=");
  });
});
