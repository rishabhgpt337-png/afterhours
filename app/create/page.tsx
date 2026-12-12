import { redirect } from 'next/navigation'

export default function LegacyCreateRedirect() {
  redirect('/host/events/new')
}
