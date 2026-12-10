import { Link } from 'react-router-dom'
import { useContentDoc } from '../lib/content'

/** Reminds the staff that the site does not take booking requests while the form is switched off. */
export function BookingFormNotice() {
  const { data, loading } = useContentDoc('settings')
  if (loading || data.bookingForm) return null
  return (
    <p className="a-alert a-alert--warning">
      Форма бронирования на сайте выключена: гости видят только контакты отеля, новые заявки не приходят. Включить её можно в
      разделе <Link to="/admin/settings">«Настройки сайта»</Link>.
    </p>
  )
}
