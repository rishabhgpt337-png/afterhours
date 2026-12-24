import Link from 'next/link'
import { InfoPage } from '../support/InfoPage'

export const metadata = { title: 'Privacy' }

export default function Privacy() {
  return (
    <InfoPage title="Privacy">
      <section>
        <h2>Sign-in and age review</h2>
        <p>We use your email or Google account to sign you in. Session cookies keep you signed in. Your profile includes a mobile number and date of birth. We use your date of birth for age review and keep it off your public profile. Adding a phone number does not verify ownership.</p>
        <p>In the local demo, enter sample details only. Demo sign-in simulates email confirmation.</p>
      </section>
      <section>
        <h2>Events and tickets</h2>
        <p>We store booking details, pass status and check-ins so organizers and authorized staff can manage entry. We use order sources and promoter referrals to calculate event totals. The host analytics view shows aggregate figures. A pending checkout can only be resumed by its buyer.</p>
        <p>Keep your QR code and any private venue address to yourself. These details don’t belong in a Reel or public caption.</p>
      </section>
      <section>
        <h2>What others see on Reels</h2>
        <p>We check attendance before accepting a clip for a public event. Moderators can review submitted clips. Once approved, the video, caption, display name, event and area can appear in the feed. We record likes and reports to operate and moderate it.</p>
        <p>Open <Link href="/reels">Reels</Link>, choose Your clips and select Withdraw clip to remove a post from the feed. A playback link already issued can remain valid for up to five minutes. Withdrawal cannot remove copies saved by other viewers.</p>
      </section>
      <section>
        <h2>Storage and requests</h2>
        <p>The live service uses Supabase for sign-in and private media storage. Withdrawal stops new public access but does not immediately erase the file. Account, booking and moderation records may remain after a post comes down.</p>
        <p>To request access, correction or deletion, use <Link href="/support#contact">Support</Link>. Identify the account and describe the change. If a clip shows you without permission, see <Link href="/safety">how to report it</Link>.</p>
      </section>
    </InfoPage>
  )
}
