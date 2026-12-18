import { api } from './index';

export const DEFAULT_SHIPPING = {
  shippingCost: 199,
  expressShippingCost: 399,
  freeShippingThreshold: 5000,
  codFee: 0,
  codEnabled: true,
};

export const DEFAULT_CONTACT = {
  contactEmail: 'aaneedlesofficial@gmail.com',
  contactPhone: '+92 307 6916882',
  address: 'Near Punjab College, Rachna Town, Ferozwala, Shahdara, Lahore, Lahore',
};

export const settingsApi = {
  getContact: async () => {
    const res = await api.get('/settings', { cache: 'no-store' });
    if (!res?.success || !res.data || typeof res.data !== 'object' || Array.isArray(res.data)) {
      throw new Error('The contact settings response was invalid.');
    }

    const settings = res.data;
    return {
      contactEmail: typeof settings.contactEmail === 'string' && settings.contactEmail.trim()
        ? settings.contactEmail.trim()
        : DEFAULT_CONTACT.contactEmail,
      contactPhone: typeof settings.contactPhone === 'string' && settings.contactPhone.trim()
        ? settings.contactPhone.trim()
        : DEFAULT_CONTACT.contactPhone,
      address: typeof settings.address === 'string' && settings.address.trim()
        ? settings.address.trim()
        : DEFAULT_CONTACT.address,
    };
  },
  getShipping: async () => {
    try {
      const res = await api.get('/settings/shipping');
      if (res.success && res.data && res.data.shipping) {
        return { ...DEFAULT_SHIPPING, ...res.data.shipping };
      }
    } catch {
      // setting not configured yet — use defaults
    }
    return { ...DEFAULT_SHIPPING };
  },
};
