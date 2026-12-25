export const INTEGRATIONS_PACKAGE_VERSION = "0.0.0";

export const SUPPORTED_BATCH_TEMPLATES = ["mbb", "vib"] as const;

export type BatchTemplateBank = (typeof SUPPORTED_BATCH_TEMPLATES)[number];
