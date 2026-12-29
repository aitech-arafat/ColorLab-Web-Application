import type { SystemRole } from '../../config/constants.js';

export type ApplicationSurface = 'storefront' | 'admin' | 'customer' | 'installer' | 'api';

export type ReleaseChannel = 'prerelease' | 'alpha' | 'beta' | 'rc' | 'stable';

export interface CoreVersionInfo {
  readonly appVersion: string;
  readonly coreVersion: string;
  readonly schemaVersion: string;
  readonly extensionApiVersion: string;
  readonly releaseChannel: ReleaseChannel;
  readonly minNodeVersion: string;
}

export type BootstrapState =
  | 'uninitialized'
  | 'initializing'
  | 'ready'
  | 'uninstalled'
  | 'maintenance'
  | 'database_unavailable'
  | 'failed';

export type ConfigCategory =
  | 'env_secret'
  | 'core'
  | 'business'
  | 'module'
  | 'theme'
  | 'deployment';

export interface ConfigEntryDescriptor {
  key: string;
  category: ConfigCategory;
  sensitive: boolean;
  source: 'env' | 'database' | 'default';
  description: string;
}

export type ServiceLifetime = 'singleton' | 'scoped';

export interface ServiceDescriptor<T = unknown> {
  id: string;
  name: string;
  required: boolean;
  dependencies?: readonly string[];
  lifetime?: ServiceLifetime;
  description?: string;
  factory: (registry: ServiceResolver) => T | Promise<T>;
}

export interface ServiceResolver {
  has(id: string): boolean;
  get<T>(id: string): T;
  getOptional<T>(id: string): T | undefined;
}

export interface RegisteredServiceMeta {
  id: string;
  name: string;
  required: boolean;
  dependencies: string[];
  lifetime: ServiceLifetime;
  initialized: boolean;
  description: string;
}

export interface HookMetadata {
  name: string;
  kind: 'action' | 'filter';
  description: string;
  owner: string;
}

export interface HookExecutionFailure {
  hookName: string;
  listenerId: string;
  errorMessage: string;
}

export interface DomainEventEnvelope<TPayload = unknown> {
  eventId: string;
  eventName: string;
  occurredAt: string;
  correlationId: string;
  actorUserId?: number | null;
  sourceModule: string;
  payload: TPayload;
}

export interface LocalizationEntry {
  en: string;
  bn: string;
}

export interface AdminNavigationItem {
  id: string;
  sectionKey: string;
  groupId: string;
  parentId?: string;
  relativePath: string;
  iconKey: string;
  label: LocalizationEntry;
  order: number;
  requiredAnyPermissions: readonly string[];
  allowedRoles?: readonly SystemRole[];
  source: 'core' | 'module';
  moduleId?: string;
  badgeKey?: 'notifications' | 'orders' | 'artwork' | 'quotes';
}

export interface AdminNavigationGroup {
  id: string;
  label: LocalizationEntry;
  order: number;
  items: AdminNavigationItem[];
}

export type ExtensionLifecycleState =
  | 'discovered'
  | 'validated'
  | 'installed'
  | 'enabled'
  | 'disabled'
  | 'error';

export type ExtensionType = 'module' | 'theme';

export interface ExtensionCompatibility {
  minCoreVersion: string;
  maxCoreVersion?: string;
  extensionApiVersion: string;
  minNodeVersion?: string;
  schemaVersion?: string;
}

export interface ModuleManifest {
  id: string;
  name: string;
  displayName: LocalizationEntry;
  version: string;
  type: 'module';
  description: string;
  author: string;
  essential: boolean;
  uninstallable: boolean;
  dependencies: readonly string[];
  routePrefixes: readonly string[];
  permissions: readonly string[];
  settingsNamespace?: string;
  hooksProvided?: readonly string[];
  compatibility: ExtensionCompatibility;
}

export interface ThemeManifest {
  id: string;
  name: string;
  displayName: LocalizationEntry;
  version: string;
  type: 'theme';
  description: string;
  author: string;
  surface: 'storefront';
  bundled: boolean;
  supportsLanguages: readonly ('en' | 'bn')[];
  supportsRtl: boolean;
  assetsNamespace: string;
  settingsNamespace?: string;
  layoutSlots: readonly string[];
  compatibility: ExtensionCompatibility;
}

export interface UpdatePackageManifest {
  packageId: string;
  targetType: 'core' | 'module' | 'theme';
  targetId: string;
  currentVersion: string;
  nextVersion: string;
  releaseChannel: ReleaseChannel;
  minCoreVersion: string;
  requiresMigration: boolean;
  checksumSha256: string;
  signatureAlgorithm: 'ed25519' | 'none';
  releaseNotesSummary: string;
  rollbackSupported: boolean;
}

export interface AuthSessionIsolationPolicy {
  storefrontCookieName: string;
  adminCookieName: string;
  adminPathHeader: string;
  enforceSeparateAdminSession: boolean;
  disallowCustomerRoleOnAdmin: boolean;
}
