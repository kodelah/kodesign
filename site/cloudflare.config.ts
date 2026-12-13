import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "kodesign-site",
    compatibilityDate: "2026-12-01",
    domains: ["kodesign.kodelah.com"],
  },
});
