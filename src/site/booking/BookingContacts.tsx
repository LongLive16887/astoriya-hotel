import { useTranslation } from 'react-i18next'
import { Mail, Phone, X } from 'lucide-react'
import { TelegramIcon, WhatsAppIcon } from '../../components/BrandIcons'
import { useContent } from '../../content/context'
import { telegramHref, telHref, whatsappHref } from '../../lib/links'

/** Shown instead of the booking form while it is switched off: how to reach the hotel directly. */
export function BookingContacts({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const { settings } = useContent()

  return (
    <div className="booking__body">
      <button type="button" className="dialog__close" onClick={onClose} aria-label={t('a11y.close')}>
        <X size={20} />
      </button>
      <div className="booking__header">
        <span className="eyebrow">{settings.hotelName}</span>
        <h2 id="booking-title" className="h-card">
          {t('booking.contactTitle')}
        </h2>
        <p>{t('booking.contactText')}</p>
      </div>

      <div className="booking__contacts">
        {/* The number itself is the label: it can also be dialled from another phone. */}
        <a className="btn btn--primary btn--block" href={telHref(settings.phone)} aria-label={`${t('actions.call')}: ${settings.phone}`}>
          <Phone />
          {settings.phone}
        </a>
        {settings.phone2 && (
          <a className="btn btn--outline btn--block" href={telHref(settings.phone2)} aria-label={`${t('actions.call')}: ${settings.phone2}`}>
            <Phone />
            {settings.phone2}
          </a>
        )}
        {settings.telegram && (
          <a className="btn btn--outline btn--block" href={telegramHref(settings.telegram)} target="_blank" rel="noopener noreferrer">
            <TelegramIcon />
            {t('actions.telegram')}
          </a>
        )}
        {settings.whatsapp && (
          <a className="btn btn--outline btn--block" href={whatsappHref(settings.whatsapp)} target="_blank" rel="noopener noreferrer">
            <WhatsAppIcon />
            {t('actions.whatsapp')}
          </a>
        )}
        {settings.email && (
          <a className="btn btn--outline btn--block" href={`mailto:${settings.email}`}>
            <Mail />
            {settings.email}
          </a>
        )}
      </div>
    </div>
  )
}
