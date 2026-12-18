'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { DEFAULT_CONTACT, settingsApi } from '@/services/settings';

const ContactSettingsContext = createContext(DEFAULT_CONTACT);

export function ContactSettingsProvider({ children }) {
  const [contact, setContact] = useState(DEFAULT_CONTACT);

  useEffect(() => {
    let active = true;
    settingsApi.getContact()
      .then((settings) => {
        if (active) setContact(settings);
      })
      .catch((error) => {
        console.error('Failed to load public contact details', error);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <ContactSettingsContext.Provider value={contact}>
      {children}
    </ContactSettingsContext.Provider>
  );
}

export function useContactSettings() {
  return useContext(ContactSettingsContext);
}
