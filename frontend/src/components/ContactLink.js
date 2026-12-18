'use client';

import { useContactSettings } from '@/components/ContactSettingsProvider';

export default function ContactLink({ field, className, children }) {
  const contact = useContactSettings();
  const values = {
    email: {
      label: contact.contactEmail,
      href: `mailto:${contact.contactEmail}`,
    },
    phone: {
      label: contact.contactPhone,
      href: `tel:${contact.contactPhone.replace(/[^\d+]/g, '')}`,
    },
    whatsapp: {
      label: contact.contactPhone,
      href: `https://wa.me/${contact.contactPhone.replace(/\D/g, '')}`,
    },
  };
  const link = values[field];

  if (!link) return null;

  return (
    <a
      href={link.href}
      className={className}
      target={field === 'whatsapp' ? '_blank' : undefined}
      rel={field === 'whatsapp' ? 'noreferrer' : undefined}
    >
      {children ?? link.label}
    </a>
  );
}
