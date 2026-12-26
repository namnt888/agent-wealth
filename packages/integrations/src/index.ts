export const INTEGRATIONS_PACKAGE_VERSION = "0.1.0";

export const SUPPORTED_BATCH_TEMPLATES = ["mbb", "vib"] as const;

export type BatchTemplateBank = (typeof SUPPORTED_BATCH_TEMPLATES)[number];

export * from "./gas/client";
export * from "./gas/schemas";
export * from "./gmail/bankParsers";
export * from "./xlsx/bankLookup";
export * from "./xlsx/cloner";
export * from "./xlsx/schemas";
