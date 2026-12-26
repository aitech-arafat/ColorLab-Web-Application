import React, { createContext, useContext, useEffect, useState } from 'react';
import { VERIFIED_BUSINESS_PROFILE } from '../config/business';
import { phase14Api } from '../services/phase14Api';

export interface PublicSettingsValues {
  businessName: string;
  businessNameBn: string;
  businessAddress: string;
  businessAddressBn: string;
  businessPhone: string;
  businessEmail: string;
  businessWebsite: string;
  brandPrimaryColor: string;
  brandAccentColor: string;
  brandLogoUrl: string;
  socialWhatsappNumber: string;
  maintenanceModeEnabled: boolean;
  maintenanceMessageEn: string;
  maintenanceMessageBn: string;
  loadedFromDb: boolean;
}

const DEFAULT_VALUES: PublicSettingsValues = {
  businessName: VERIFIED_BUSINESS_PROFILE.nameEn,
  businessNameBn: VERIFIED_BUSINESS_PROFILE.nameBn,
  businessAddress: VERIFIED_BUSINESS_PROFILE.addressEn,
  businessAddressBn: VERIFIED_BUSINESS_PROFILE.addressBn,
  businessPhone: VERIFIED_BUSINESS_PROFILE.phone,
  businessEmail: '',
  businessWebsite: VERIFIED_BUSINESS_PROFILE.website,
  brandPrimaryColor: '#142B4A',
  brandAccentColor: '#F28C28',
  brandLogoUrl: '',
  socialWhatsappNumber: '8801575820538',
  maintenanceModeEnabled: false,
  maintenanceMessageEn: '',
  maintenanceMessageBn: '',
  loadedFromDb: false,
};

const PublicSettingsContext = createContext<PublicSettingsValues>(DEFAULT_VALUES);

export function PublicSettingsProvider({ children }: { children: React.ReactNode }) {
  const [values, setValues] = useState<PublicSettingsValues>(DEFAULT_VALUES);

  useEffect(() => {
    let active = true;
    phase14Api
      .getPublicSettings()
      .then((res) => {
        if (!active || !res?.settings) return;
        const s = res.settings;
        setValues({
          businessName: String(s.business_name || DEFAULT_VALUES.businessName),
          businessNameBn: String(s.business_name_bn || DEFAULT_VALUES.businessNameBn),
          businessAddress: String(s.business_address || DEFAULT_VALUES.businessAddress),
          businessAddressBn: String(s.business_address_bn || DEFAULT_VALUES.businessAddressBn),
          businessPhone: String(s.business_phone || DEFAULT_VALUES.businessPhone),
          businessEmail: String(s.business_email || ''),
          businessWebsite: String(s.business_website || DEFAULT_VALUES.businessWebsite),
          brandPrimaryColor: String(s.brand_primary_color || '#142B4A'),
          brandAccentColor: String(s.brand_accent_color || '#F28C28'),
          brandLogoUrl: String(s.brand_logo_url || ''),
          socialWhatsappNumber: String(s.social_whatsapp_number || '8801575820538'),
          maintenanceModeEnabled: Boolean(s.maintenance_mode_enabled),
          maintenanceMessageEn: String(s.maintenance_message_en || ''),
          maintenanceMessageBn: String(s.maintenance_message_bn || ''),
          loadedFromDb: res.source === 'database',
        });
      })
      .catch(() => {
        // Keep safe ColorLab defaults if backend or DB is unavailable
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <PublicSettingsContext.Provider value={values}>{children}</PublicSettingsContext.Provider>
  );
}

export function usePublicSettings(): PublicSettingsValues {
  return useContext(PublicSettingsContext);
}
