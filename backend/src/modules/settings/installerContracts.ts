/**
 * Phase 15 Installation Wizard Integration Contracts (INTERNAL SERVICE ONLY).
 * Do NOT expose these functions as public HTTP endpoints before Phase 15 is approved.
 * Reuses Phase 14 typed settings validation, SMTP probe logic, and storage checks.
 */

export interface InstallerBusinessProfileInput {
  businessName: string;
  businessNameBn: string;
  businessAddress: string;
  businessPhone: string;
  businessEmail?: string;
  defaultLanguage: 'en' | 'bn';
  defaultTimezone: string;
  defaultCurrency: string;
}

export interface InstallerPreflightSummary {
  nodeVersion: string;
  databaseConfigured: boolean;
  smtpConfigured: boolean;
  encryptionKeyConfigured: boolean;
  storageWritable: boolean;
  installedLockPresent: boolean;
}

export interface InstallerSettingsSeederContract {
  validateBusinessProfile(input: InstallerBusinessProfileInput): { valid: boolean; errors: string[] };
  applyInitialSettings(input: InstallerBusinessProfileInput): Promise<{ appliedKeys: string[] }>;
  getPreflightSummary(): Promise<InstallerPreflightSummary>;
}

export const INSTALLER_RESERVED_SETTING_KEYS = [
  'business_name',
  'business_name_bn',
  'business_address',
  'business_phone',
  'business_email',
  'default_language',
  'default_timezone',
  'default_currency',
] as const;
