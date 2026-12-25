import Link from 'next/link'
import { InfoPage } from './InfoPage'
import { z } from 'zod'

export const metadata = { title: 'Support and appeals' }
export const dynamic = 'force-dynamic'

export default function Support() {
  const contact = z.email().safeParse(process.env.SUPPORT_EMAIL?.trim())
  return (
    <InfoPage title="Support and appeals">
      <section id="contact">
        <h2>Contact the team</h2>
        {contact.success ? (
          <p>Email <a href={'mailto:' + contact.data}>{contact.data}</a> from your sign-in address. Use a short subject that describes the problem.</p>
        ) : (
          <p>A support email hasn’t been published here yet. Check the <a href="https://www.instagram.com/dwn2night/" rel="noreferrer">official dwn2night profile</a> for current contact options.</p>
        )}
        <p>Keep personal details out of public comments. Never send sign-in links, passwords, payment details, ID photos or ticket QR codes.</p>
      </section>
      <section id="age">
        <h2>Arrange an 18+ check</h2>
        <p>Ask the team above whether a trained reviewer is available. During the check, refresh the sign-in screen and show the reference and a valid photo ID in person. You can choose a non-Aadhaar ID. Never send a scan, number or photo.</p>
        <p>The reference changes every five minutes. It identifies your signed-in account and cannot prove your age. If no reviewer is available, access stays on hold.</p>
      </section>
      <section id="appeal">
        <h2>Appeal a decision</h2>
        <p>If you believe an age check, account restriction or clip decision was wrong, use the contact option above. Put “Appeal” in the subject and include your username, the decision date and what you want reviewed. For a clip, include the event name and posting date.</p>
        <p>For a date of birth correction, ask for a private way to verify the change. A pending age review means access is still on hold. You can check the status on the <Link href="/auth">sign-in page</Link>.</p>
      </section>
      <section id="refunds">
        <h2>Tickets and refunds</h2>
        <p>Open <Link href="/account/bookings">Bookings</Link> for your order status and <Link href="/account/tickets">Tickets</Link> for confirmed passes. For a problem with a paid event, select Report an issue on the booking.</p>
        <p>Live payments and refunds are currently unavailable. Check the event’s refund policy and deadline before contacting the seller.</p>
        <p>For an actual charge or missing ticket, contact the original ticket seller with the event, order reference and purchase date. Avoid retrying a payment until you’ve checked the order status.</p>
      </section>
      <section>
        <h2>Report a listing or video</h2>
        <p>Use Report on the event page or the flag on a Reel. See <Link href="/safety">reporting and safety</Link> for instructions. For an urgent issue at an event, contact venue staff directly.</p>
      </section>
    </InfoPage>
  )
}
