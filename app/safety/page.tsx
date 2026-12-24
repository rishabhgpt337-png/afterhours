import Link from 'next/link'
import { InfoPage } from '../support/InfoPage'

export const metadata = { title: 'Safety and reporting' }

export default function Safety() {
  return (
    <InfoPage title="Safety and reporting">
      <section>
        <h2>Age and entry</h2>
        <p>You must be at least 18 to join dwn2night. Enter your own date of birth. Access stays on hold while your age is under review. If a decision looks wrong, <Link href="/support#appeal">request another review</Link>.</p>
        <p>Some events have a higher minimum age. Check the listing before booking and bring valid government photo ID for entry. Account approval alone does not guarantee entry.</p>
      </section>
      <section>
        <h2>At the event</h2>
        <p>Respect personal boundaries and venue rules. Don’t share a private address, pass or transfer link publicly. If you feel unsafe, seek help from venue staff or local emergency services. In-app reports are for review and cannot provide immediate assistance.</p>
      </section>
      <section>
        <h2>Before posting</h2>
        <p>Only post from public events where you checked in. Get permission from everyone identifiable in your video and make sure you have rights to the footage and sound. Leave out minors, private locations, ID cards and QR codes. Remove a clip if someone withdraws consent.</p>
      </section>
      <section id="report">
        <h2>Report a problem</h2>
        <p>On <Link href="/reels">Reels</Link>, select the flag, choose the reason and submit. For unwanted footage, choose Privacy or consent. Moderators can review the clip and remove it.</p>
        <p>For misleading information, suspicious ticket sales or safety concerns, open the <Link href="/events">event listing</Link>, select Report and describe what happened. Include the relevant time and location without sharing a private street address.</p>
        <p>If you can’t sign in, use <Link href="/support#contact">Support</Link>. Give the event name, date and enough information to locate the post without reposting it.</p>
      </section>
    </InfoPage>
  )
}
