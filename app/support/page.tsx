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
      <section id="appeal">
        <h2>Appeal a decision</h2>
        <p>If you believe an age check, account restriction or clip decision was wrong, use the contact option above. Put “Appeal” in the subject and include your username, the decision date and what you want reviewed. For a clip, include the event name and posting date.</p>
        <p>For a date of birth correction, ask for a private way to verify the change. A pending age review means access is still on hold. You can check the status on the <Link href="/auth">sign-in page</Link>.</p>
      </section>
      <section id="refunds">
        <h2>Tickets and refunds</h2>
        <p>Check the event’s refundable percentage and deadline. In the demo, open <Link href="/account/tickets">Tickets</Link>, select an eligible pass and choose Refund. Review the amount before confirming. This applies to every pass on the original order.</p>
        <p>Used or transferred passes normally exclude the order. A cancelled event qualifies for a full demo reversal. Check <Link href="/account/bookings">Bookings</Link> for the receipt. Demo transactions move no money.</p>
        <p>For an actual charge or missing ticket, contact the original ticket seller with the event, order reference and purchase date. Avoid retrying a payment until you’ve checked the order status.</p>
      </section>
      <section>
        <h2>Report a listing or video</h2>
        <p>Use Report on the event page or the flag on a Reel. See <Link href="/safety">reporting and safety</Link> for instructions. For an urgent issue at an event, contact venue staff directly.</p>
      </section>
    </InfoPage>
  )
}
