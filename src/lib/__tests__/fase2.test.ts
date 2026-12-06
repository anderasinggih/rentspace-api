import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

describe("PWA manifest dan konfigurasi tema Fase 2", () => {
  it("menghasilkan manifest standalone yang mengarah ke /dashboard", () => {
    const data = manifest();
    expect(data.name).toBe("RentalPlus");
    expect(data.short_name).toBe("RentalPlus");
    expect(data.display).toBe("standalone");
    expect(data.start_url).toBe("/dashboard");
    expect(data.icons?.length).toBeGreaterThanOrEqual(2);
  });
});
