export type Language = 'en' | 'bn';

export interface SystemOverviewResponse {
  success: boolean;
  data: {
    business: {
      name: string;
      address: string;
      phone: string;
      website: string;
      currency: string;
      currencySymbol: string;
      supportedLanguages: Language[];
    };
    platform: {
      phase: string;
      apiPrefix: string;
      databaseStatus: string;
      installed: boolean;
      smtpConfigured?: boolean;
      rolesCount: number;
      modulesCount: number;
    };
  };
}
