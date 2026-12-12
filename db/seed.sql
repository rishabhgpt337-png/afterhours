-- ============================================================================
-- Afterhours (Mumbai) — Comprehensive Seed Data
-- 85 profiles (50 attendees, 10 hosts, 15 promoters, 4 club owners, 4 staff, 2 admins)
-- 6 Mumbai clubs, 20 Mumbai events (incl. 8 house parties & 3 past events),
-- ~40 tickets, VIP tables, orders, referrals, payouts, subscriptions, reviews,
-- reports, follows, favorites, notifications, audit_logs, discount_codes.
-- ============================================================================

-- 1. Platform Config
INSERT INTO platform_config (
  id, default_commission_bps, club_commission_bps, gateway_fee_bps, promoter_default_bps,
  club_basic_fee_paise, club_pro_fee_paise, club_enterprise_fee_paise, payout_hold_hours
) VALUES (1, 1000, 1200, 236, 500, 200000, 499900, 999900, 24)
ON CONFLICT (id) DO NOTHING;

-- 2. Profiles: 6 Primary Demo Personas + 49 Attendees + 9 Hosts + 14 Promoters + 3 Club Owners + 3 Staff + 1 Admin
INSERT INTO profiles (
  id, role, username, display_name, avatar, phone, city, bio, instagram,
  is_verified, verification_status, suspended, razorpay_account_id
) VALUES
-- Primary Demo Personas (accessible via Demo Role Switcher)
('demo-attendee', 'attendee', 'aarav_m', 'Aarav Mehta', 'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&w=1400&q=80', '+919820110001', 'Mumbai', 'Bandra nights, vinyl sets, and late-night ramen runs.', '@aarav.mumbai', true, 'verified', false, NULL),
('demo-host', 'host', 'ananya_hosts', 'Ananya Verma', 'https://images.unsplash.com/photo-1527529482837-4698179dc6ce?auto=format&fit=crop&w=1400&q=80', '+919820110002', 'Mumbai', 'Curating Pali Hill terrace socials & intimate techno listening rooms.', '@ananya.afterhours', true, 'verified', false, 'acc_DemoHostAnanya01'),
('demo-club-owner', 'club_owner', 'vikram_kittysu', 'Vikramaditya Oberoi', 'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=1400&q=80', '+919820110003', 'Mumbai', 'Founder & nightlife director across Andheri & Worli.', '@vikram.nights', true, 'verified', false, 'acc_DemoClubVikram01'),
('demo-promoter', 'promoter', 'kabir_nights', 'Kabir Malhotra', 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1400&q=80', '+919820110004', 'Mumbai', 'Guestlist & VIP table curator for Bandra, Worli & Lower Parel.', '@kabir.vip', true, 'verified', false, 'acc_DemoPromKabir01'),
('demo-staff', 'staff', 'rohan_scanner', 'Rohan Sawant', 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=1400&q=80', '+919820110005', 'Mumbai', 'Lead door operations & VIP concierge manager.', '@rohan.ops', true, 'verified', false, NULL),
('demo-admin', 'admin', 'sid_admin', 'Siddharth Rao', 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80', '+919820110006', 'Mumbai', 'Afterhours Trust, Safety & Marketplace Operations.', '@afterhours.in', true, 'verified', false, NULL),

-- Additional Club Owners (3)
('club-owner-02', 'club_owner', 'riya_trilogy', 'Riya Deshmukh', NULL, '+919820220002', 'Mumbai', 'Juhu beachfront nightlife & sea-view lounges.', '@riya.trilogy', true, 'verified', false, 'acc_ClubOwnerRiya02'),
('club-owner-03', 'club_owner', 'karan_bandra', 'Karan Kapoor', NULL, '+919820220003', 'Mumbai', 'Linking Road rooftop & cocktail culture.', '@karan.bandra', true, 'verified', false, 'acc_ClubOwnerKaran03'),
('club-owner-04', 'club_owner', 'meera_parel', 'Meera Krishnan', NULL, '+919820220004', 'Mumbai', 'Underground electronic music & live culture in Lower Parel.', '@meera.parel', true, 'verified', false, 'acc_ClubOwnerMeera04'),

-- Additional Staff (3)
('staff-02', 'staff', 'nikhil_door', 'Nikhil Parab', NULL, '+919820330002', 'Mumbai', 'Door check-in lead at Aer Worli.', '@nikhil.door', true, 'verified', false, NULL),
('staff-03', 'staff', 'pooja_vip', 'Pooja Nair', NULL, '+919820330003', 'Mumbai', 'VIP table host at Trilogy Juhu.', '@pooja.vip', true, 'verified', false, NULL),
('staff-04', 'staff', 'arjun_gate', 'Arjun Shinde', NULL, '+919820330004', 'Mumbai', 'Gate supervisor at antiSOCIAL.', '@arjun.gate', true, 'verified', false, NULL),

-- Additional Admin (1, total 2 admins)
('admin-02', 'admin', 'naina_trust', 'Naina Kulkarni', NULL, '+919820440002', 'Mumbai', 'Compliance & KYC verification specialist.', '@naina.trust', true, 'verified', false, NULL),

-- Additional Hosts (9, total 10 hosts)
('host-02', 'host', 'zoya_pali', 'Zoya Merchant', NULL, '+919820550002', 'Mumbai', 'House parties & vinyl supper nights in Pali Hill.', '@zoya.pali', true, 'verified', false, 'acc_HostZoya02'),
('host-03', 'host', 'dev_colaba', 'Devansh Parekh', NULL, '+919820550003', 'Mumbai', 'Art-loft gatherings & jazz afterhours in Colaba.', '@dev.colaba', true, 'verified', false, 'acc_HostDev03'),
('host-04', 'host', 'tara_juhu', 'Tara Singhania', NULL, '+919820550004', 'Mumbai', 'Juhu villa pool parties & sunset selectors.', '@tara.juhu', true, 'verified', false, 'acc_HostTara04'),
('host-05', 'host', 'ayaan_powai', 'Ayaan Qureshi', NULL, '+919820550005', 'Mumbai', 'IIT & Powai campus fests and indie sound showcases.', '@ayaan.powai', true, 'verified', false, 'acc_HostAyaan05'),
('host-06', 'host', 'sana_khar', 'Sana Gill', NULL, '+919820550006', 'Mumbai', 'Khar West listening bars & curated house sets.', '@sana.khar', true, 'verified', false, 'acc_HostSana06'),
('host-07', 'host', 'vihaan_worli', 'Vihaan Chawla', NULL, '+919820550007', 'Mumbai', 'Sea-facing Worli penthouses & Afro-house sundowners.', '@vihaan.worli', false, 'pending', false, 'acc_HostVihaan07'),
('host-08', 'host', 'ira_bandra', 'Ira Sen', NULL, '+919820550008', 'Mumbai', 'Chapel Road backyard acoustics & late-night disco.', '@ira.bandra', true, 'verified', false, 'acc_HostIra08'),
('host-09', 'host', 'raghav_andheri', 'Raghav Joshi', NULL, '+919820550009', 'Mumbai', 'Warehouse bass nights & hip-hop cyphers in Andheri.', '@raghav.andheri', false, 'pending', false, NULL),
('host-10', 'host', 'khushi_parel', 'Khushi Bhatia', NULL, '+919820550010', 'Mumbai', 'Lower Parel rooftop socials & comedy-meets-beats.', '@khushi.parel', true, 'verified', false, 'acc_HostKhushi10'),

-- Additional Promoters (14, total 15 promoters)
('promoter-02', 'promoter', 'aditya_pr', 'Aditya Khanna', NULL, '+919820660002', 'Mumbai', 'Bandra & Khar VIP guestlists.', '@aditya.pr', true, 'verified', false, 'acc_Prom02'),
('promoter-03', 'promoter', 'neha_nights', 'Neha Talwar', NULL, '+919820660003', 'Mumbai', 'South Mumbai & Worli penthouse circles.', '@neha.nights', true, 'verified', false, 'acc_Prom03'),
('promoter-04', 'promoter', 'yash_mumbai', 'Yashvardhan Shetty', NULL, '+919820660004', 'Mumbai', 'Juhu & Andheri Saturday night specialist.', '@yash.mumbai', true, 'verified', false, 'acc_Prom04'),
('promoter-05', 'promoter', 'diya_guestlist', 'Diya Sethi', NULL, '+919820660005', 'Mumbai', 'Techno & melodic house community.', '@diya.guestlist', true, 'verified', false, NULL),
('promoter-06', 'promoter', 'sahil_lounge', 'Sahil Makhija', NULL, '+919820660006', 'Mumbai', 'Corporate & founders afterparties.', '@sahil.lounge', true, 'verified', false, NULL),
('promoter-07', 'promoter', 'kajal_vip', 'Kajal Ahuja', NULL, '+919820660007', 'Mumbai', 'Bottle service & VIP tables at Aer & Trilogy.', '@kajal.vip', true, 'verified', false, NULL),
('promoter-08', 'promoter', 'om_campus', 'Omkar Deshpande', NULL, '+919820660008', 'Mumbai', 'Powai & college nightlife ambassador.', '@om.campus', false, 'pending', false, NULL),
('promoter-09', 'promoter', 'malvika_ah', 'Malvika Hegde', NULL, '+919820660009', 'Mumbai', 'Bandra West creative mixers.', '@malvika.ah', true, 'verified', false, NULL),
('promoter-10', 'promoter', 'farhan_beats', 'Farhan Shaikh', NULL, '+919820660010', 'Mumbai', 'Hip-hop & Afrobeat nights.', '@farhan.beats', true, 'verified', false, NULL),
('promoter-11', 'promoter', 'simran_social', 'Simran Kaur', NULL, '+919820660011', 'Mumbai', 'antiSOCIAL & Lower Parel regulars.', '@simran.social', true, 'verified', false, NULL),
('promoter-12', 'promoter', 'harsh_club', 'Harshil Gandhi', NULL, '+919820660012', 'Mumbai', 'Sunday sundowners & rooftop tables.', '@harsh.club', true, 'verified', false, NULL),
('promoter-13', 'promoter', 'palak_sobo', 'Palak Jhaveri', NULL, '+919820660013', 'Mumbai', 'Colaba & Fort private previews.', '@palak.sobo', false, 'pending', false, NULL),
('promoter-14', 'promoter', 'varun_suburb', 'Varun Thakkar', NULL, '+919820660014', 'Mumbai', 'Andheri & Juhu bottle table concierge.', '@varun.suburb', true, 'verified', false, NULL),
('promoter-15', 'promoter', 'ishita_fest', 'Ishita Chatterjee', NULL, '+919820660015', 'Mumbai', 'Festival passes & group packages.', '@ishita.fest', true, 'verified', false, NULL),

-- Additional Attendees (49, total 50 attendees)
('attendee-02', 'attendee', 'reyansh_k', 'Reyansh Kulkarni', NULL, '+919820770002', 'Mumbai', 'Techno & vinyl.', '', true, 'verified', false, NULL),
('attendee-03', 'attendee', 'myrah_d', 'Myrah Dsouza', NULL, '+919820770003', 'Mumbai', 'Bandra house parties.', '', false, 'unverified', false, NULL),
('attendee-04', 'attendee', 'kian_s', 'Kian Shah', NULL, '+919820770004', 'Mumbai', 'Rooftop cocktails.', '', true, 'verified', false, NULL),
('attendee-05', 'attendee', 'avani_p', 'AvaniPatel', NULL, '+919820770005', 'Mumbai', 'Live indie & EDM.', '', false, 'unverified', false, NULL),
('attendee-06', 'attendee', 'ishaan_b', 'Ishaan Bajaj', NULL, '+919820770006', 'Mumbai', 'Late night sets.', '', true, 'verified', false, NULL),
('attendee-07', 'attendee', 'kiara_n', 'Kiara Narang', NULL, '+919820770007', 'Mumbai', 'Juhu Sundays.', '', false, 'unverified', false, NULL),
('attendee-08', 'attendee', 'pratham_r', 'Pratham Roy', NULL, '+919820770008', 'Mumbai', 'Powai student.', '', false, 'unverified', false, NULL),
('attendee-09', 'attendee', 'nisha_v', 'Nisha Vora', NULL, '+919820770009', 'Mumbai', 'Afrobeat & Disco.', '', true, 'verified', false, NULL),
('attendee-10', 'attendee', 'shaurya_g', 'Shaurya Goel', NULL, '+919820770010', 'Mumbai', 'Lower Parel nights.', '', false, 'unverified', false, NULL),
('attendee-11', 'attendee', 'anvi_m', 'Anvi Modi', NULL, '+919820770011', 'Mumbai', 'Colaba art & jazz.', '', true, 'verified', false, NULL),
('attendee-12', 'attendee', 'vedant_t', 'Vedant Tiwari', NULL, '+919820770012', 'Mumbai', 'Hip-hop heads.', '', false, 'unverified', false, NULL),
('attendee-13', 'attendee', 'saisha_c', 'Saisha Chopra', NULL, '+919820770013', 'Mumbai', 'Sundowner regular.', '', true, 'verified', false, NULL),
('attendee-14', 'attendee', 'aryan_j', 'Aryan Jadhav', NULL, '+919820770014', 'Mumbai', 'Andheri West.', '', false, 'unverified', false, NULL),
('attendee-15', 'attendee', 'tanya_s', 'Tanya Suri', NULL, '+919820770015', 'Mumbai', 'Bollywood & Commercial.', '', false, 'unverified', false, NULL),
('attendee-16', 'attendee', 'dhruv_l', 'Dhruv Lalwani', NULL, '+919820770016', 'Mumbai', 'Tech house.', '', true, 'verified', false, NULL),
('attendee-17', 'attendee', 'ria_b', 'Ria Bhardwaj', NULL, '+919820770017', 'Mumbai', 'Khar evenings.', '', false, 'unverified', false, NULL),
('attendee-18', 'attendee', 'kabir_d', 'Kabir Dalal', NULL, '+919820770018', 'Mumbai', 'Worli sea face.', '', false, 'unverified', false, NULL),
('attendee-19', 'attendee', 'mehak_a', 'Mehak Arora', NULL, '+919820770019', 'Mumbai', 'Pool parties.', '', true, 'verified', false, NULL),
('attendee-20', 'attendee', 'parth_n', 'Parth Naik', NULL, '+919820770020', 'Mumbai', 'Music festivals.', '', false, 'unverified', false, NULL),
('attendee-21', 'attendee', 'aanya_s', 'Aanya Sengupta', NULL, '+919820770021', 'Mumbai', 'Bandra socials.', '', false, 'unverified', false, NULL),
('attendee-22', 'attendee', 'neel_k', 'Neel Kamath', NULL, '+919820770022', 'Mumbai', 'Vinyl & cocktails.', '', true, 'verified', false, NULL),
('attendee-23', 'attendee', 'zara_r', 'Zara Rodrigues', NULL, '+919820770023', 'Mumbai', 'Chapel Road.', '', false, 'unverified', false, NULL),
('attendee-24', 'attendee', 'rishi_m', 'Rishi Merchant', NULL, '+919820770024', 'Mumbai', 'VIP tables.', '', false, 'unverified', false, NULL),
('attendee-25', 'attendee', 'aditi_g', 'Aditi Gokhale', NULL, '+919820770025', 'Mumbai', 'Powai.', '', false, 'unverified', false, NULL),
('attendee-26', 'attendee', 'samar_v', 'Samarth Vaidya', NULL, '+919820770026', 'Mumbai', 'EDM.', '', false, 'unverified', false, NULL),
('attendee-27', 'attendee', 'trisha_p', 'Trisha Parekh', NULL, '+919820770027', 'Mumbai', 'House music.', '', true, 'verified', false, NULL),
('attendee-28', 'attendee', 'veer_s', 'Veer Singh', NULL, '+919820770028', 'Mumbai', 'Afterhours.', '', false, 'unverified', false, NULL),
('attendee-29', 'attendee', 'naira_k', 'Naira Kapoor', NULL, '+919820770029', 'Mumbai', 'Pali Hill.', '', false, 'unverified', false, NULL),
('attendee-30', 'attendee', 'rohit_m', 'Rohit Menon', NULL, '+919820770030', 'Mumbai', 'Lower Parel.', '', false, 'unverified', false, NULL),
('attendee-31', 'attendee', 'siddhi_b', 'Siddhi Bane', NULL, '+919820770031', 'Mumbai', 'Colaba.', '', false, 'unverified', false, NULL),
('attendee-32', 'attendee', 'tanay_h', 'Tanay Hathi', NULL, '+919820770032', 'Mumbai', 'Juhu.', '', false, 'unverified', false, NULL),
('attendee-33', 'attendee', 'kriti_d', 'Kriti Desai', NULL, '+919820770033', 'Mumbai', 'Worli.', '', false, 'unverified', false, NULL),
('attendee-34', 'attendee', 'armaan_z', 'Armaan Zaidi', NULL, '+919820770034', 'Mumbai', 'Andheri.', '', false, 'unverified', false, NULL),
('attendee-35', 'attendee', 'shreya_t', 'Shreya Tandon', NULL, '+919820770035', 'Mumbai', 'Khar.', '', false, 'unverified', false, NULL),
('attendee-36', 'attendee', 'nikunj_p', 'Nikunj Poddar', NULL, '+919820770036', 'Mumbai', 'Bandra.', '', false, 'unverified', false, NULL),
('attendee-37', 'attendee', 'mahek_j', 'Mahek Jain', NULL, '+919820770037', 'Mumbai', 'Disco nights.', '', false, 'unverified', false, NULL),
('attendee-38', 'attendee', 'pranav_c', 'Pranav Chitre', NULL, '+919820770038', 'Mumbai', 'Techno.', '', false, 'unverified', false, NULL),
('attendee-39', 'attendee', 'samaira_k', 'Samaira Khosla', NULL, '+919820770039', 'Mumbai', 'House parties.', '', false, 'unverified', false, NULL),
('attendee-40', 'attendee', 'dev_n', 'Dev Nayak', NULL, '+919820770040', 'Mumbai', 'Mumbai.', '', false, 'unverified', false, NULL),
('attendee-41', 'attendee', 'riya_w', 'Riya Wadhwa', NULL, '+919820770041', 'Mumbai', 'Mumbai.', '', false, 'unverified', false, NULL),
('attendee-42', 'attendee', 'arav_s', 'Aravind Subramanian', NULL, '+919820770042', 'Mumbai', 'Powai.', '', false, 'unverified', false, NULL),
('attendee-43', 'attendee', 'kavya_r', 'Kavya Raman', NULL, '+919820770043', 'Mumbai', 'Colaba.', '', false, 'unverified', false, NULL),
('attendee-44', 'attendee', 'mohit_b', 'Mohit Bansal', NULL, '+919820770044', 'Mumbai', 'Worli.', '', false, 'unverified', false, NULL),
('attendee-45', 'attendee', 'ananya_g', 'Ananya Gupta', NULL, '+919820770045', 'Mumbai', 'Bandra.', '', false, 'unverified', false, NULL),
('attendee-46', 'attendee', 'kunal_p', 'Kunal Phadke', NULL, '+919820770046', 'Mumbai', 'Juhu.', '', false, 'unverified', false, NULL),
('attendee-47', 'attendee', 'esha_m', 'Esha Mahajan', NULL, '+919820770047', 'Mumbai', 'Andheri.', '', false, 'unverified', false, NULL),
('attendee-48', 'attendee', 'varad_s', 'Varad Sathe', NULL, '+919820770048', 'Mumbai', 'Lower Parel.', '', false, 'unverified', false, NULL),
('attendee-49', 'attendee', 'pooja_k', 'Pooja Khandelwal', NULL, '+919820770049', 'Mumbai', 'Khar.', '', false, 'unverified', false, NULL),
('attendee-50', 'attendee', 'zaid_m', 'Zaid Merchant', NULL, '+919820770050', 'Mumbai', 'Colaba.', '', false, 'unverified', false, NULL)
ON CONFLICT (id) DO NOTHING;

-- 3. Clubs (6 iconic Mumbai venues)
INSERT INTO clubs (
  id, owner_id, name, slug, description, address, area, city, lat, lng,
  cover, logo, socials, verification_status, subscription_tier, subscription_status,
  commission_bps, monthly_fee_paise
) VALUES
('club-kitty-su', 'demo-club-owner', 'Kitty Su Mumbai', 'kitty-su-mumbai',
 'Iconic high-energy nightclub inside The Lalit known for international DJ residencies, dramatic lighting rigs, and late-night electronic showcases.',
 'The Lalit Mumbai, Sahar Airport Road, Andheri East, Mumbai 400059', 'Andheri', 'Mumbai', 19.1075, 72.8825,
 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80', NULL,
 '{"instagram":"@kittysumumbai","website":"https://kittysu.com"}'::jsonb,
 'verified', 'pro', 'active', 1200, 499900),

('club-aer', 'demo-club-owner', 'Aer', 'aer-worli',
 'Open-air rooftop lounge on the 34th floor of Four Seasons Worli offering panoramic Arabian Sea views, sunset cocktails, and melodic house.',
 'Four Seasons Hotel, 1/136 Dr. E. Moses Road, Worli, Mumbai 400018', 'Worli', 'Mumbai', 18.9942, 72.8211,
 'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=1400&q=80', NULL,
 '{"instagram":"@aermumbai","website":"https://fourseasons.com/mumbai"}'::jsonb,
 'verified', 'enterprise', 'active', 1000, 999900),

('club-trilogy', 'club-owner-02', 'Trilogy', 'trilogy-juhu',
 'Sea-facing Juhu nightclub featuring a sprawling LED ceiling, VIP skyboxes, and weekend Bollywood + Commercial crossovers.',
 'Hotel Sea Princess, Juhu Tara Road, Juhu, Mumbai 400049', 'Juhu', 'Mumbai', 19.0933, 72.8271,
 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1400&q=80', NULL,
 '{"instagram":"@trilogymumbai"}'::jsonb,
 'verified', 'pro', 'active', 1200, 499900),

('club-escobar', 'club-owner-03', 'Escobar', 'escobar-bandra',
 'Bandra West rooftop bar & tapas lounge famous for its 77-foot bar, Afrobeat Fridays, and Linking Road late-night crowd.',
 '199 Linking Road, 4th Floor, Bandra West, Mumbai 400050', 'Bandra West', 'Mumbai', 19.0644, 72.8355,
 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1400&q=80', NULL,
 '{"instagram":"@escobarmumbai"}'::jsonb,
 'verified', 'pro', 'active', 1200, 499900),

('club-antisocial', 'club-owner-04', 'antiSOCIAL', 'antisocial-lower-parel',
 'Mumbai''s cultural bunker in Lower Parel hosting underground techno, drum & bass, hip-hop cyphers, and warehouse-scale live acts.',
 'Mathuradas Mill Compound, Senapati Bapat Marg, Lower Parel, Mumbai 400013', 'Lower Parel', 'Mumbai', 19.0022, 72.8286,
 'https://images.unsplash.com/photo-1545128485-c400e7702796?auto=format&fit=crop&w=1400&q=80', NULL,
 '{"instagram":"@antisocialoffline"}'::jsonb,
 'verified', 'enterprise', 'active', 1000, 999900),

('club-bonobo', 'club-owner-03', 'Bonobo', 'bonobo-bandra',
 'Beloved Bandra open-air terrace bar known for vinyl disco, funk selectors, and zero-pretense neighborhood energy.',
 '2nd Floor, Kenilworth Mall, Off Linking Road, Bandra West, Mumbai 400050', 'Bandra West', 'Mumbai', 19.0628, 72.8347,
 'https://images.unsplash.com/photo-1543007630-9710e4a00a20?auto=format&fit=crop&w=1400&q=80', NULL,
 '{"instagram":"@bonobobandra"}'::jsonb,
 'verified', 'basic', 'active', 1200, 200000)
ON CONFLICT (id) DO NOTHING;

-- 4. Club Staff
INSERT INTO club_staff (id, club_id, user_id, role, invite_email, status) VALUES
('cs-01', 'club-kitty-su', 'demo-staff', 'scanner', 'rohan@kittysu.in', 'active'),
('cs-02', 'club-aer', 'demo-staff', 'manager', 'rohan@aermumbai.in', 'active'),
('cs-03', 'club-aer', 'staff-02', 'scanner', 'nikhil@aermumbai.in', 'active'),
('cs-04', 'club-trilogy', 'staff-03', 'manager', 'pooja@trilogymumbai.in', 'active'),
('cs-05', 'club-escobar', 'demo-staff', 'scanner', 'rohan@escobar.in', 'active'),
('cs-06', 'club-antisocial', 'staff-04', 'scanner', 'arjun@antisocial.in', 'active'),
('cs-07', 'club-bonobo', 'demo-staff', 'promoter_manager', 'rohan@bonobo.in', 'active')
ON CONFLICT (id) DO NOTHING;

-- 5. Club Subscriptions
INSERT INTO subscriptions (id, club_id, tier, amount_paise, status, gateway_subscription_id, current_period_start, current_period_end) VALUES
('sub-kitty-su', 'club-kitty-su', 'pro', 499900, 'active', 'sub_rzp_kittysu_01', now() - interval '12 days', now() + interval '18 days'),
('sub-aer', 'club-aer', 'enterprise', 999900, 'active', 'sub_rzp_aer_01', now() - interval '9 days', now() + interval '21 days'),
('sub-trilogy', 'club-trilogy', 'pro', 499900, 'active', 'sub_rzp_trilogy_01', now() - interval '15 days', now() + interval '15 days'),
('sub-escobar', 'club-escobar', 'pro', 499900, 'active', 'sub_rzp_escobar_01', now() - interval '4 days', now() + interval '26 days'),
('sub-antisocial', 'club-antisocial', 'enterprise', 999900, 'active', 'sub_rzp_antisocial_01', now() - interval '20 days', now() + interval '10 days'),
('sub-bonobo', 'club-bonobo', 'basic', 200000, 'active', 'sub_rzp_bonobo_01', now() - interval '7 days', now() + interval '23 days')
ON CONFLICT (id) DO NOTHING;

-- 6. Events (20 Mumbai events: club nights, 8 house parties [several private + approval], college fest, rooftop sundowner, pool party, music festival, + 3 recently past events)
INSERT INTO events (
  id, organizer_id, club_id, title, slug, description, cover, gallery,
  starts_at, ends_at, venue_name, venue_address, area, city, lat, lng,
  category, music_genres, tags, age_restriction, is_private, private_invite_code,
  approval_required, max_capacity, status, refund_policy_bps, refund_deadline_hours,
  commission_override_bps, featured_until
) VALUES
-- 1. Club Night — Kitty Su Mumbai (Tonight / Tomorrow)
('evt-kittysu-neon', 'demo-club-owner', 'club-kitty-su',
 'Neon Frequencies: Berlin to Andheri', 'neon-frequencies-kitty-su',
 'Late-night melodic techno takeover at Kitty Su featuring an international headliner alongside Mumbai''s sharpest modular selectors. Laser arrays, Funktion-One clarity, and doors open till 3:30 AM.',
 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=1400&q=80','https://images.unsplash.com/photo-1574391884720-bbc3740c59d1?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '1 day' + interval '16 hours 30 minutes',
 date_trunc('day', now()) + interval '1 day' + interval '22 hours',
 'Kitty Su Mumbai', 'The Lalit Mumbai, Sahar Airport Road, Andheri East, Mumbai 400059',
 'Andheri', 'Mumbai', 19.1075, 72.8825,
 'nightclub', ARRAY['Techno','House'], ARRAY['Late Night','Funktion-One','VIP Tables'], 21, false, NULL, false, 420, 'published', 10000, 24, NULL, now() + interval '5 days'),

-- 2. Rooftop Sundowner — Aer Worli
('evt-aer-sundowner', 'demo-club-owner', 'club-aer',
 'Golden Hour 34: Sea-View Sundowner', 'golden-hour-34-aer-worli',
 '34 floors above the Worli coastline. Deep organic house, handcrafted botanical spritzes, and an unobstructed Arabian Sea sunset transitioning into starlit deep house.',
 'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '2 days' + interval '12 hours',
 date_trunc('day', now()) + interval '2 days' + interval '18 hours 30 minutes',
 'Aer Rooftop Lounge', 'Four Seasons Hotel, 1/136 Dr. E. Moses Road, Worli, Mumbai 400018',
 'Worli', 'Mumbai', 18.9942, 72.8211,
 'rooftop_party', ARRAY['House','Afrobeat'], ARRAY['Sundowner','Sea View','Dress Smart'], 21, false, NULL, false, 220, 'published', 10000, 24, NULL, now() + interval '4 days'),

-- 3. Club Night — antiSOCIAL Lower Parel
('evt-antisocial-sub', 'club-owner-04', 'club-antisocial',
 'Subterranean 04: Boiler Room Edition', 'subterranean-04-antisocial',
 '360-degree DJ booth right on the Lower Parel dancefloor. Raw warehouse techno, breakbeats, and zero VIP barriers until 3 AM.',
 'https://images.unsplash.com/photo-1545128485-c400e7702796?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '3 days' + interval '15 hours 30 minutes',
 date_trunc('day', now()) + interval '3 days' + interval '21 hours 30 minutes',
 'antiSOCIAL Lower Parel', 'Mathuradas Mill Compound, Senapati Bapat Marg, Lower Parel, Mumbai 400013',
 'Lower Parel', 'Mumbai', 19.0022, 72.8286,
 'nightclub', ARRAY['Techno','EDM'], ARRAY['360 Booth','Underground','Warehouse'], 21, false, NULL, false, 500, 'published', 7500, 24, NULL, now() + interval '7 days'),

-- 4. Music Festival — Lower Parel
('evt-parel-fest', 'club-owner-04', 'club-antisocial',
 'Mill District Sound Festival 2026', 'mill-district-sound-festival',
 'Two-stage indoor-outdoor electronic & hip-hop showcase across Mathuradas Mill Compound featuring 14 Mumbai & international artists, vinyl pop-ups, and midnight food stalls.',
 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1506157786151-b8491531f063?auto=format&fit=crop&w=1400&q=80','https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '10 days' + interval '16 hours',
 date_trunc('day', now()) + interval '11 days' + interval '1 hour',
 'Mathuradas Mill Courtyard', 'Mathuradas Mill Compound, Lower Parel, Mumbai 400013',
 'Lower Parel', 'Mumbai', 19.0025, 72.8289,
 'music_festival', ARRAY['EDM','Hip-Hop','Techno','House'], ARRAY['2 Stages','Festival','Food Popups'], 18, false, NULL, false, 1200, 'published', 8000, 48, 900, now() + interval '10 days'),

-- 5. Pool Party — Juhu (Trilogy / Villa)
('evt-juhu-pool', 'host-04', NULL,
 'Solstice Splash: Juhu Villa Pool Party', 'solstice-splash-juhu-pool',
 'Sun-drenched afternoon pool party in a private Juhu bungalow garden. Floating cabanas, tropical house, Afrobeat selectors, and artisanal gelato bar.',
 'https://images.unsplash.com/photo-1530103862676-de8c9debad1d?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1528495612343-9ca9f4a4de28?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '4 days' + interval '14 hours',
 date_trunc('day', now()) + interval '4 days' + interval '21 hours',
 'Tara Garden Villa', '14th Road, Juhu Scheme, Juhu, Mumbai 400049',
 'Juhu', 'Mumbai', 19.1011, 72.8267,
 'pool_party', ARRAY['House','Afrobeat','Commercial'], ARRAY['Poolside','Day Party','Cabanas'], 21, false, NULL, true, 120, 'published', 10000, 24, NULL, now() + interval '4 days'),

-- 6. College Party — Powai
('evt-powai-fest', 'host-05', NULL,
 'Powai Lakefront Glow Fest', 'powai-lakefront-glow-fest',
 'Mumbai''s biggest inter-college neon night overlooking Powai Lake. Commercial, Bollywood remixes, and big-room EDM drops with student ID discounts.',
 'https://images.unsplash.com/photo-1501281668745-f7f57925c3b4?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1540039155733-5bb30b53aa14?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '6 days' + interval '19 hours',
 date_trunc('day', now()) + interval '6 days' + interval '23 hours 55 minutes',
 'Hiranandani Amphitheatre Arena', 'Central Avenue, Hiranandani Gardens, Powai, Mumbai 400076',
 'Powai', 'Mumbai', 19.1187, 72.9073,
 'college_party', ARRAY['Bollywood','EDM','Commercial'], ARRAY['Campus','Neon','Student Friendly'], 18, false, NULL, false, 600, 'published', 10000, 24, 800, NULL),

-- 7. Club Night — Escobar Bandra West
('evt-escobar-afro', 'club-owner-03', 'club-escobar',
 'Lagos to Linking: Afrobeat & Hip-Hop Night', 'lagos-to-linking-escobar',
 'Amapiano, Afrobeat, and golden-era Hip-Hop across Escobar''s open-air Bandra terrace. Signature smoky mezcal cocktails and midnight percussionists.',
 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1525268323446-0505b6fe7778?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '2 days' + interval '21 hours 30 minutes',
 date_trunc('day', now()) + interval '3 days' + interval '2 hours 30 minutes',
 'Escobar Bandra', '199 Linking Road, 4th Floor, Bandra West, Mumbai 400050',
 'Bandra West', 'Mumbai', 19.0644, 72.8355,
 'nightclub', ARRAY['Afrobeat','Hip-Hop'], ARRAY['Terrace','Amapiano','Bandra'], 21, false, NULL, false, 280, 'published', 10000, 24, NULL, NULL),

-- 8. Club Night — Trilogy Juhu
('evt-trilogy-bolly', 'club-owner-02', 'club-trilogy',
 'Midnight Velvet: Bollywood & Commercial Luxe', 'midnight-velvet-trilogy',
 'Saturday night glamour by the Juhu shoreline. High-octane Bollywood edits, commercial chart-toppers, and VIP bottle parades.',
 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '5 days' + interval '22 hours',
 date_trunc('day', now()) + interval '6 days' + interval '3 hours',
 'Trilogy Superclub', 'Hotel Sea Princess, Juhu Tara Road, Juhu, Mumbai 400049',
 'Juhu', 'Mumbai', 19.0933, 72.8271,
 'nightclub', ARRAY['Bollywood','Commercial'], ARRAY['VIP Tables','Sea Facing','Saturday'], 21, false, NULL, false, 380, 'published', 5000, 24, NULL, NULL),

-- 9. Club Night — Bonobo Bandra West
('evt-bonobo-disco', 'club-owner-03', 'club-bonobo',
 'Disco Sabotage: Vinyl Terrace Session', 'disco-sabotage-bonobo',
 'Pure all-vinyl nu-disco, boogie, and classic house under string lights at Bonobo. No laptops, no guestlist drama, just groove.',
 'https://images.unsplash.com/photo-1543007630-9710e4a00a20?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '1 day' + interval '20 hours 30 minutes',
 date_trunc('day', now()) + interval '2 days' + interval '1 hour 30 minutes',
 'Bonobo Bandra', '2nd Floor, Kenilworth Mall, Off Linking Road, Bandra West, Mumbai 400050',
 'Bandra West', 'Mumbai', 19.0628, 72.8347,
 'nightclub', ARRAY['Disco','House'], ARRAY['Vinyl Only','Open Air','Bandra'], 21, false, NULL, false, 180, 'published', 10000, 12, NULL, NULL),

-- 10. House Party #1 (Private + Approval Required) — Bandra West (Pali Hill)
('evt-hp-pali-terrace', 'demo-host', NULL,
 'Pali Hill Rooftop Afterhours (Invite Only)', 'pali-hill-rooftop-afterhours',
 'Intimate 45-guest penthouse gathering tucked into Pali Hill. Analog synths, deep house vinyl, craft negronis, and midnight wood-fired pizza. Exact flat address unlocks once approved.',
 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1527529482837-4698179dc6ce?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '2 days' + interval '16 hours 30 minutes',
 date_trunc('day', now()) + interval '2 days' + interval '21 hours 30 minutes',
 'Private Penthouse, Pali Hill', 'Penthouse 802, Gulmohar Enclave, Zig Zag Road, Pali Hill, Bandra West, Mumbai 400050',
 'Bandra West', 'Mumbai', 19.0609, 72.8266,
 'house_party', ARRAY['House','Disco'], ARRAY['Invite Only','Penthouse','BYOB Friendly'], 21, true, 'PALI2026', true, 45, 'published', 10000, 24, NULL, NULL),

-- 11. House Party #2 (Private + Approval Required) — Colaba
('evt-hp-colaba-loft', 'host-03', NULL,
 'Colaba Art-Loft Midnight Listening', 'colaba-art-loft-listening',
 'Heritage sea-breeze loft near Ballard Estate turned into a warm ambient-to-techno listening sanctuary. Curated crowd of designers, musicians, and night owls.',
 'https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '4 days' + interval '16 hours',
 date_trunc('day', now()) + interval '4 days' + interval '21 hours',
 'Private Heritage Loft, Colaba', '3rd Floor, Hormuz Mansion, Arthur Bunder Road, Colaba, Mumbai 400005',
 'Colaba', 'Mumbai', 18.9167, 72.8304,
 'house_party', ARRAY['Techno','House'], ARRAY['Art Loft','Intimate','Approval Required'], 21, true, 'COLABA88', true, 50, 'published', 10000, 24, NULL, NULL),

-- 12. House Party #3 (Public / Approval Required) — Khar
('evt-hp-khar-hi-fi', 'host-06', NULL,
 'Khar West Hi-Fi Apartment Sessions', 'khar-west-hifi-sessions',
 'Custom Klipsch horn speakers, candlelit living room, and selectors spinning rare disco, jazz-funk, and soulful house in Khar West.',
 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1525268323446-0505b6fe7778?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '3 days' + interval '14 hours 30 minutes',
 date_trunc('day', now()) + interval '3 days' + interval '19 hours 30 minutes',
 'Sana''s Listening Room', '16th Road, Khar West, Mumbai 400052',
 'Khar', 'Mumbai', 19.0702, 72.8321,
 'house_party', ARRAY['Disco','House'], ARRAY['Hi-Fi','Intimate','Cocktails'], 21, false, NULL, true, 40, 'published', 10000, 12, NULL, NULL),

-- 13. House Party #4 (Private + Approval) — Juhu
('evt-hp-juhu-bungalow', 'host-04', NULL,
 'Moonlight Bungalow Soiree', 'moonlight-bungalow-juhu',
 'Secret Juhu lane bungalow garden takeover with fairy lights, fire-pit lounges, and melodic techno until dawn.',
 'https://images.unsplash.com/photo-1528495612343-9ca9f4a4de28?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '7 days' + interval '21 hours',
 date_trunc('day', now()) + interval '8 days' + interval '3 hours',
 'Private Bungalow, Juhu', 'Bungalow 12, Hatkesh Society, NS Road 7, Juhu, Mumbai 400049',
 'Juhu', 'Mumbai', 19.1041, 72.8290,
 'house_party', ARRAY['Techno','Afrobeat'], ARRAY['Garden Villa','Private','Afterhours'], 21, true, 'JUHU77', true, 70, 'published', 10000, 24, NULL, NULL),

-- 14. House Party #5 (Public) — Bandra West (Chapel Road)
('evt-hp-chapel-road', 'host-08', NULL,
 'Chapel Road Courtyard Jam & Disco', 'chapel-road-courtyard-jam',
 'Old Portuguese-style Bandra bungalow courtyard transformed with analog projectors, live sax + DJ sets, and cold brew espresso martinis.',
 'https://images.unsplash.com/photo-1527529482837-4698179dc6ce?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '5 days' + interval '14 hours 30 minutes',
 date_trunc('day', now()) + interval '5 days' + interval '20 hours',
 'Courtyard House, Chapel Road', '44 Chapel Road, Ranwar Village, Bandra West, Mumbai 400050',
 'Bandra West', 'Mumbai', 19.0558, 72.8281,
 'house_party', ARRAY['Disco','House','Afrobeat'], ARRAY['Courtyard','Ranwar','Live Sax'], 21, false, NULL, false, 65, 'published', 10000, 24, NULL, NULL),

-- 15. House Party #6 (Private + Approval) — Worli Sea Face
('evt-hp-worli-penthouse', 'host-07', NULL,
 'Worli Sea-Link Penthouse 42', 'worli-sea-link-penthouse-42',
 'Ultra-selective private penthouse party overlooking the Bandra-Worli Sea Link. Deep Afro-house, private chef midnight sliders, strict guestlist.',
 'https://images.unsplash.com/photo-1464366400600-7168b8af9bc3?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1575444758702-4a6b9222336e?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '8 days' + interval '21 hours 30 minutes',
 date_trunc('day', now()) + interval '9 days' + interval '2 hours 30 minutes',
 'Private Penthouse, Worli Sea Face', '42nd Floor, Sea Link Tower B, Worli Sea Face, Mumbai 400018',
 'Worli', 'Mumbai', 19.0052, 72.8156,
 'private_event', ARRAY['Afrobeat','House'], ARRAY['Sea Link View','Black Card','Invite Only'], 21, true, 'WORLI42', true, 55, 'published', 10000, 24, NULL, NULL),

-- 16. House Party #7 (Public) — Powai
('evt-hp-powai-founders', 'host-05', NULL,
 'Powai Rooftop Founders & Creators Mixer', 'powai-founders-creators-mixer',
 'Casual drinks, hip-hop & house beats, and zero-pitch networking on a lakeside Powai terrace.',
 'https://images.unsplash.com/photo-1525268323446-0505b6fe7778?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1519671482749-fd09be7ccebf?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '9 days' + interval '19 hours 30 minutes',
 date_trunc('day', now()) + interval '10 days' + interval '0 hours 30 minutes',
 'Lakeview Terrace, Powai', 'Wing C Penthouse, Lake Homes, Powai, Mumbai 400076',
 'Powai', 'Mumbai', 19.1243, 72.9052,
 'house_party', ARRAY['Hip-Hop','House','Commercial'], ARRAY['Founders','Lakeside','Free RSVP'], 18, false, NULL, false, 80, 'published', 10000, 12, NULL, NULL),

-- 17. House Party #8 (Public + Approval) — Andheri
('evt-hp-andheri-cypher', 'host-09', NULL,
 'Versova Studio Loft: Basement Cypher', 'versova-studio-loft-cypher',
 'Raw hip-hop, trap, and bass music inside a soundproofed Versova film-score loft. Underground MCs + DJ sets.',
 'https://images.unsplash.com/photo-1508700115892-45ecd05ae2ad?auto=format&fit=crop&w=1400&q=80',
 ARRAY['https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?auto=format&fit=crop&w=1400&q=80'],
 date_trunc('day', now()) + interval '11 days' + interval '21 hours',
 date_trunc('day', now()) + interval '12 days' + interval '2 hours',
 'Versova Sound Loft', 'Lane 4, Aram Nagar Part 2, Versova, Andheri West, Mumbai 400061',
 'Andheri', 'Mumbai', 19.1362, 72.8124,
 'house_party', ARRAY['Hip-Hop','EDM'], ARRAY['Versova','Cypher','Bass'], 18, false, NULL, true, 60, 'published', 10000, 24, NULL, NULL),

-- 18. Recently Past Event #1 — Kitty Su (3 days ago)
('evt-past-kittysu-01', 'demo-club-owner', 'club-kitty-su',
 'Afterdark Rituals Vol. 11', 'afterdark-rituals-vol-11',
 'Sold-out peak-time techno marathon at Kitty Su Mumbai.',
 'https://images.unsplash.com/photo-1574391884720-bbc3740c59d1?auto=format&fit=crop&w=1400&q=80',
 ARRAY[]::text[],
 date_trunc('day', now()) - interval '3 days' + interval '22 hours',
 date_trunc('day', now()) - interval '2 days' + interval '3 hours 30 minutes',
 'Kitty Su Mumbai', 'The Lalit Mumbai, Sahar Airport Road, Andheri East, Mumbai 400059',
 'Andheri', 'Mumbai', 19.1075, 72.8825,
 'nightclub', ARRAY['Techno','House'], ARRAY['Sold Out','Techno'], 21, false, NULL, false, 350, 'completed', 10000, 24, NULL, NULL),

-- 19. Recently Past Event #2 — Aer Worli (6 days ago)
('evt-past-aer-02', 'demo-club-owner', 'club-aer',
 'Sunset Echoes at Aer', 'sunset-echoes-at-aer',
 'Deep melodic house sundowner above Worli with live percussion.',
 'https://images.unsplash.com/photo-1575444758702-4a6b9222336e?auto=format&fit=crop&w=1400&q=80',
 ARRAY[]::text[],
 date_trunc('day', now()) - interval '6 days' + interval '17 hours 30 minutes',
 date_trunc('day', now()) - interval '5 days' + interval '1 hour',
 'Aer Rooftop Lounge', 'Four Seasons Hotel, Worli, Mumbai 400018',
 'Worli', 'Mumbai', 18.9942, 72.8211,
 'rooftop_party', ARRAY['House','Afrobeat'], ARRAY['Sundowner','Worli'], 21, false, NULL, false, 200, 'completed', 10000, 24, NULL, NULL),

-- 20. Recently Past Event #3 — House Party Bandra (9 days ago)
('evt-past-pali-03', 'demo-host', NULL,
 'Pali Hill Vinyl & Mezcal Vol. 2', 'pali-hill-vinyl-mezcal-vol-2',
 'Intimate terrace gathering in Bandra West with all-night disco edits.',
 'https://images.unsplash.com/photo-1504196606672-aef5c9cefc92?auto=format&fit=crop&w=1400&q=80',
 ARRAY[]::text[],
 date_trunc('day', now()) - interval '9 days' + interval '21 hours',
 date_trunc('day', now()) - interval '8 days' + interval '2 hours',
 'Private Penthouse, Pali Hill', 'Penthouse 802, Zig Zag Road, Bandra West, Mumbai 400050',
 'Bandra West', 'Mumbai', 19.0609, 72.8266,
 'house_party', ARRAY['Disco','House'], ARRAY['Vinyl','House Party'], 21, true, 'PALIOLD', true, 40, 'completed', 10000, 24, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- 7. Ticket Tiers (for all 20 events)
INSERT INTO ticket_tiers (id, event_id, name, price_paise, quantity, sold_count, max_per_order, is_vip, perks) VALUES
-- Kitty Su Neon
('tier-kittysu-eb', 'evt-kittysu-neon', 'Early Bird Stag', 99900, 120, 94, 4, false, ARRAY['Entry before 11:30 PM']),
('tier-kittysu-ga', 'evt-kittysu-neon', 'General Admission', 149900, 220, 88, 6, false, ARRAY['All-night entry']),
('tier-kittysu-vip', 'evt-kittysu-neon', 'Backstage VIP Pass', 349900, 60, 24, 4, true, ARRAY['Express lane','Backstage lounge access','1 welcome drink']),
-- Aer Sundowner
('tier-aer-ga', 'evt-aer-sundowner', 'Sunset Cover Entry', 199900, 160, 102, 4, false, ARRAY['Full cover redeemable on drinks']),
('tier-aer-vip', 'evt-aer-sundowner', 'Skyline Deck Pass', 399900, 60, 28, 4, true, ARRAY['Reserved bar seating','Priority lift access']),
-- antiSOCIAL Subterranean
('tier-anti-eb', 'evt-antisocial-sub', 'Early Raver', 69900, 150, 150, 4, false, ARRAY['Entry before 11 PM']),
('tier-anti-ga', 'evt-antisocial-sub', 'Phase 2 General', 99900, 350, 165, 6, false, ARRAY['Full warehouse access']),
-- Mill District Festival
('tier-fest-ga', 'evt-parel-fest', 'Festival Day Pass', 149900, 800, 310, 6, false, ARRAY['Access to both stages','Re-entry wristband']),
('tier-fest-vip', 'evt-parel-fest', 'VIP Backstage & Viewing Deck', 399900, 250, 64, 4, true, ARRAY['Elevated viewing deck','Dedicated bar & restrooms']),
-- Juhu Pool Party
('tier-juhu-pool-ga', 'evt-juhu-pool', 'Poolside Pass', 129900, 90, 42, 4, false, ARRAY['Pool access','Welcome tropical cooler']),
('tier-juhu-pool-vip', 'evt-juhu-pool', 'Cabana Daybed Pass', 299900, 30, 12, 4, true, ARRAY['Daybed lounge','Towel service']),
-- Powai Glow Fest
('tier-powai-stu', 'evt-powai-fest', 'Student Pass (Valid ID)', 49900, 400, 240, 4, false, ARRAY['Valid college ID at gate']),
('tier-powai-ga', 'evt-powai-fest', 'General Entry', 79900, 200, 85, 6, false, ARRAY['Open entry']),
-- Escobar
('tier-escobar-ga', 'evt-escobar-afro', 'Couple / Stag Entry', 129900, 220, 96, 4, false, ARRAY['Full cover redeemable']),
('tier-escobar-vip', 'evt-escobar-afro', 'Terrace VIP Bar', 249900, 60, 18, 4, true, ARRAY['Priority terrace access']),
-- Trilogy
('tier-trilogy-ga', 'evt-trilogy-bolly', 'General Club Entry', 150000, 280, 120, 4, false, ARRAY['Full cover redeemable']),
('tier-trilogy-vip', 'evt-trilogy-bolly', 'Skybox VIP Entry', 350000, 100, 32, 4, true, ARRAY['Skybox mezzanine access']),
-- Bonobo
('tier-bonobo-rsvp', 'evt-bonobo-disco', 'Early Cover Pass', 50000, 180, 74, 4, false, ARRAY['100% redeemable on drinks']),
-- House Parties (8)
('tier-hp-pali-ga', 'evt-hp-pali-terrace', 'Approved Guest Pass', 149900, 45, 22, 2, false, ARRAY['Open craft bar till 1 AM','Wood-fired pizza']),
('tier-hp-colaba-ga', 'evt-hp-colaba-loft', 'Loft Listener Pass', 119900, 50, 19, 2, false, ARRAY['Welcome cocktail','Vinyl listening']),
('tier-hp-khar-ga', 'evt-hp-khar-hi-fi', 'Hi-Fi Entry', 99900, 40, 18, 2, false, ARRAY['Complimentary craft punch']),
('tier-hp-juhu-ga', 'evt-hp-juhu-bungalow', 'Bungalow Pass', 179900, 70, 28, 3, false, ARRAY['Garden bar access','Midnight sliders']),
('tier-hp-chapel-ga', 'evt-hp-chapel-road', 'Courtyard Pass', 79900, 65, 31, 4, false, ARRAY['Welcome espresso martini']),
('tier-hp-worli-vip', 'evt-hp-worli-penthouse', 'Penthouse Black Pass', 299900, 55, 24, 2, true, ARRAY['Top-shelf open bar','Valet parking']),
('tier-hp-powai-free', 'evt-hp-powai-founders', 'Community RSVP', 0, 80, 46, 2, false, ARRAY['Free entry with RSVP']),
('tier-hp-andheri-ga', 'evt-hp-andheri-cypher', 'Cypher Entry', 59900, 60, 24, 3, false, ARRAY['Live cypher & sets']),
-- Past Events (3)
('tier-past-kittysu-ga', 'evt-past-kittysu-01', 'General Admission', 149900, 350, 342, 4, false, ARRAY['All-night entry']),
('tier-past-aer-ga', 'evt-past-aer-02', 'Sunset Cover', 199900, 200, 188, 4, false, ARRAY['Full cover']),
('tier-past-pali-ga', 'evt-past-pali-03', 'Guest Pass', 149900, 40, 38, 2, false, ARRAY['Open bar'])
ON CONFLICT (id) DO NOTHING;

-- 8. VIP Tables
INSERT INTO vip_tables (id, club_id, event_id, name, image, min_spend_paise, max_guests, slots, booked_slots, deposit_paise, perks) VALUES
('vip-kittysu-booth', 'club-kitty-su', 'evt-kittysu-neon', 'Main Console VIP Booth', 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1400&q=80', 4500000, 8, 4, 2, 1000000, ARRAY['8 VIP wristbands','Dedicated bottle server','Priority valet','2 premium mixers']),
('vip-kittysu-stage', 'club-kitty-su', 'evt-kittysu-neon', 'Backstage Owner''s Table', 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80', 7500000, 10, 2, 1, 1500000, ARRAY['10 backstage passes','DJ booth adjacency','Chauffeur drop']),
('vip-aer-sea', 'club-aer', 'evt-aer-sundowner', 'Arabian Sea Edge Cabana', 'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=1400&q=80', 5000000, 6, 4, 2, 1200000, ARRAY['6 Sunset Deck entries','Private skyline lounge','Signature tapas platter']),
('vip-trilogy-sky', 'club-trilogy', 'evt-trilogy-bolly', 'Skybox Mezzanine Lounge', 'https://images.unsplash.com/photo-1545128485-c400e7702796?auto=format&fit=crop&w=1400&q=80', 6000000, 10, 3, 1, 1500000, ARRAY['10 Skybox entries','Bottle parade service','Private concierge']),
('vip-escobar-deck', 'club-escobar', 'evt-escobar-afro', 'Linking Road Terrace Table', 'https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=1400&q=80', 3000000, 6, 5, 2, 750000, ARRAY['6 entries','Dedicated bartender','Complimentary mezcal flight'])
ON CONFLICT (id) DO NOTHING;

-- 9. Promoters (15)
INSERT INTO promoters (id, user_id, referral_code, commission_bps, tier, status, total_earned_paise) VALUES
('prom-01', 'demo-promoter', 'KABIR20', 700, 'platinum', 'active', 184500),
('prom-02', 'promoter-02', 'ADITYA10', 500, 'gold', 'active', 92000),
('prom-03', 'promoter-03', 'NEHA20', 600, 'gold', 'active', 112500),
('prom-04', 'promoter-04', 'YASH50', 500, 'silver', 'active', 45000),
('prom-05', 'promoter-05', 'DIYA15', 500, 'silver', 'active', 38000),
('prom-06', 'promoter-06', 'SAHILVIP', 600, 'gold', 'active', 76000),
('prom-07', 'promoter-07', 'KAJALVIP', 700, 'platinum', 'active', 154000),
('prom-08', 'promoter-08', 'OMCAMPUS', 500, 'silver', 'pending', 0),
('prom-09', 'promoter-09', 'MALVIKA10', 500, 'silver', 'active', 29000),
('prom-10', 'promoter-10', 'FARHAN24', 500, 'silver', 'active', 41000),
('prom-11', 'promoter-11', 'SIMRAN10', 600, 'gold', 'active', 64000),
('prom-12', 'promoter-12', 'HARSHVIP', 500, 'silver', 'active', 33000),
('prom-13', 'promoter-13', 'PALAKSOBO', 500, 'silver', 'pending', 0),
('prom-14', 'promoter-14', 'VARUN99', 500, 'silver', 'active', 52000),
('prom-15', 'promoter-15', 'ISHITA10', 600, 'gold', 'active', 87500)
ON CONFLICT (id) DO NOTHING;

-- 10. Discount Codes
INSERT INTO discount_codes (id, code, event_id, club_id, discount_type, discount_value, max_discount_paise, min_order_paise, max_uses, used_count, expires_at, active) VALUES
('dc-after10', 'AFTER10', NULL, NULL, 'percent', 10, 50000, 50000, 500, 42, now() + interval '90 days', true),
('dc-bandra200', 'BANDRA200', NULL, NULL, 'flat', 20000, 20000, 90000, 300, 19, now() + interval '60 days', true),
('dc-vip500', 'VIP500', NULL, NULL, 'flat', 50000, 50000, 250000, 200, 11, now() + interval '60 days', true)
ON CONFLICT (id) DO NOTHING;

-- 11. Orders (mix of confirmed, requested, approved, vip_table, past orders)
INSERT INTO orders (
  id, user_id, event_id, club_id, tier_id, vip_table_id, order_type, status,
  quantity, unit_price_paise, total_paise, platform_fee_paise, gateway_fee_paise, organizer_net_paise,
  discount_code, discount_paise, referral_code, gateway_order_id, gateway_payment_id, paid_at, created_at
) VALUES
-- Demo Attendee upcoming confirmed + requested orders
('ord-demo-01', 'demo-attendee', 'evt-kittysu-neon', 'club-kitty-su', 'tier-kittysu-ga', NULL, 'ticket', 'confirmed', 2, 149900, 306875, 35976, 7075, 263824, NULL, 0, 'KABIR20', 'order_rzp_demo01', 'pay_rzp_demo01', now() - interval '1 day', now() - interval '1 day'),
('ord-demo-02', 'demo-attendee', 'evt-hp-pali-terrace', NULL, 'tier-hp-pali-ga', NULL, 'ticket', 'confirmed', 1, 149900, 153438, 14990, 3538, 134910, NULL, 0, NULL, 'order_rzp_demo02', 'pay_rzp_demo02', now() - interval '2 days', now() - interval '2 days'),
('ord-demo-03', 'demo-attendee', 'evt-hp-worli-penthouse', NULL, 'tier-hp-worli-vip', NULL, 'ticket', 'requested', 1, 299900, 306978, 29990, 7078, 269910, NULL, 0, NULL, NULL, NULL, NULL, now() - interval '6 hours'),
('ord-demo-04', 'demo-attendee', 'evt-hp-powai-founders', NULL, 'tier-hp-powai-free', NULL, 'ticket', 'confirmed', 1, 0, 0, 0, 0, 0, NULL, 0, NULL, NULL, NULL, now() - interval '3 days', now() - interval '3 days'),

-- Pending approval requests on demo-host's Pali Hill event
('ord-req-01', 'attendee-02', 'evt-hp-pali-terrace', NULL, 'tier-hp-pali-ga', NULL, 'ticket', 'requested', 2, 149900, 306875, 29980, 7075, 269820, NULL, 0, NULL, NULL, NULL, NULL, now() - interval '5 hours'),
('ord-req-02', 'attendee-03', 'evt-hp-pali-terrace', NULL, 'tier-hp-pali-ga', NULL, 'ticket', 'requested', 1, 149900, 153438, 14990, 3538, 134910, NULL, 0, NULL, NULL, NULL, NULL, now() - interval '3 hours'),
('ord-req-03', 'attendee-04', 'evt-hp-juhu-bungalow', NULL, 'tier-hp-juhu-ga', NULL, 'ticket', 'approved', 2, 179900, 368291, 35980, 8491, 323820, NULL, 0, NULL, NULL, NULL, NULL, now() - interval '4 hours'),

-- VIP Table confirmed orders
('ord-vip-01', 'attendee-24', 'evt-kittysu-neon', 'club-kitty-su', NULL, 'vip-kittysu-booth', 'vip_table', 'confirmed', 1, 1000000, 1023600, 120000, 23600, 880000, NULL, 0, 'KABIR20', 'order_rzp_vip01', 'pay_rzp_vip01', now() - interval '2 days', now() - interval '2 days'),
('ord-vip-02', 'attendee-06', 'evt-aer-sundowner', 'club-aer', NULL, 'vip-aer-sea', 'vip_table', 'confirmed', 1, 1200000, 1228320, 120000, 28320, 1080000, NULL, 0, 'KAJALVIP', 'order_rzp_vip02', 'pay_rzp_vip02', now() - interval '1 day', now() - interval '1 day'),

-- Confirmed upcoming ticket orders across events (totalling ~40 tickets!)
('ord-05', 'attendee-02', 'evt-kittysu-neon', 'club-kitty-su', 'tier-kittysu-eb', NULL, 'ticket', 'confirmed', 2, 99900, 204515, 23976, 4715, 175824, NULL, 0, 'KABIR20', 'order_rzp_05', 'pay_rzp_05', now() - interval '2 days', now() - interval '2 days'),
('ord-06', 'attendee-04', 'evt-kittysu-neon', 'club-kitty-su', 'tier-kittysu-vip', NULL, 'ticket', 'confirmed', 2, 349900, 716315, 83976, 16515, 615824, NULL, 0, 'ADITYA10', 'order_rzp_06', 'pay_rzp_06', now() - interval '2 days', now() - interval '2 days'),
('ord-07', 'attendee-06', 'evt-aer-sundowner', 'club-aer', 'tier-aer-ga', NULL, 'ticket', 'confirmed', 2, 199900, 409235, 39980, 9435, 359820, NULL, 0, 'NEHA20', 'order_rzp_07', 'pay_rzp_07', now() - interval '1 day', now() - interval '1 day'),
('ord-08', 'attendee-07', 'evt-aer-sundowner', 'club-aer', 'tier-aer-vip', NULL, 'ticket', 'confirmed', 1, 399900, 409338, 39990, 9438, 359910, NULL, 0, 'KABIR20', 'order_rzp_08', 'pay_rzp_08', now() - interval '1 day', now() - interval '1 day'),
('ord-09', 'attendee-08', 'evt-antisocial-sub', 'club-antisocial', 'tier-anti-ga', NULL, 'ticket', 'confirmed', 3, 99900, 306773, 29970, 7073, 269730, NULL, 0, 'SIMRAN10', 'order_rzp_09', 'pay_rzp_09', now() - interval '2 days', now() - interval '2 days'),
('ord-10', 'attendee-09', 'evt-parel-fest', 'club-antisocial', 'tier-fest-ga', NULL, 'ticket', 'confirmed', 2, 149900, 306875, 26982, 7075, 272818, NULL, 0, 'ISHITA10', 'order_rzp_10', 'pay_rzp_10', now() - interval '3 days', now() - interval '3 days'),
('ord-11', 'attendee-10', 'evt-parel-fest', 'club-antisocial', 'tier-fest-vip', NULL, 'ticket', 'confirmed', 2, 399900, 818675, 71982, 18875, 727818, NULL, 0, 'KABIR20', 'order_rzp_11', 'pay_rzp_11', now() - interval '3 days', now() - interval '3 days'),
('ord-12', 'attendee-11', 'evt-juhu-pool', NULL, 'tier-juhu-pool-ga', NULL, 'ticket', 'confirmed', 2, 129900, 265935, 25980, 6135, 233820, NULL, 0, 'YASH50', 'order_rzp_12', 'pay_rzp_12', now() - interval '1 day', now() - interval '1 day'),
('ord-13', 'attendee-12', 'evt-powai-fest', NULL, 'tier-powai-stu', NULL, 'ticket', 'confirmed', 4, 49900, 204311, 15968, 4711, 183632, NULL, 0, 'OMCAMPUS', 'order_rzp_13', 'pay_rzp_13', now() - interval '2 days', now() - interval '2 days'),
('ord-14', 'attendee-13', 'evt-escobar-afro', 'club-escobar', 'tier-escobar-ga', NULL, 'ticket', 'confirmed', 2, 129900, 265935, 31176, 6135, 228624, NULL, 0, 'FARHAN24', 'order_rzp_14', 'pay_rzp_14', now() - interval '1 day', now() - interval '1 day'),
('ord-15', 'attendee-14', 'evt-trilogy-bolly', 'club-trilogy', 'tier-trilogy-ga', NULL, 'ticket', 'confirmed', 2, 150000, 307080, 36000, 7080, 264000, NULL, 0, 'VARUN99', 'order_rzp_15', 'pay_rzp_15', now() - interval '1 day', now() - interval '1 day'),
('ord-16', 'attendee-15', 'evt-bonobo-disco', 'club-bonobo', 'tier-bonobo-rsvp', NULL, 'ticket', 'confirmed', 2, 50000, 102360, 12000, 2360, 88000, NULL, 0, 'MALVIKA10', 'order_rzp_16', 'pay_rzp_16', now() - interval '1 day', now() - interval '1 day'),
('ord-17', 'attendee-16', 'evt-hp-colaba-loft', NULL, 'tier-hp-colaba-ga', NULL, 'ticket', 'confirmed', 2, 119900, 245463, 23980, 5663, 215820, NULL, 0, NULL, 'order_rzp_17', 'pay_rzp_17', now() - interval '2 days', now() - interval '2 days'),
('ord-18', 'attendee-17', 'evt-hp-chapel-road', NULL, 'tier-hp-chapel-ga', NULL, 'ticket', 'confirmed', 2, 79900, 163571, 15980, 3771, 143820, NULL, 0, NULL, 'order_rzp_18', 'pay_rzp_18', now() - interval '2 days', now() - interval '2 days'),

-- Past event confirmed orders (checked in & reviewed)
('ord-past-01', 'demo-attendee', 'evt-past-kittysu-01', 'club-kitty-su', 'tier-past-kittysu-ga', NULL, 'ticket', 'confirmed', 2, 149900, 306875, 35976, 7075, 263824, NULL, 0, 'KABIR20', 'order_rzp_past01', 'pay_rzp_past01', now() - interval '5 days', now() - interval '5 days'),
('ord-past-02', 'attendee-02', 'evt-past-kittysu-01', 'club-kitty-su', 'tier-past-kittysu-ga', NULL, 'ticket', 'confirmed', 1, 149900, 153438, 17988, 3538, 131912, NULL, 0, NULL, 'order_rzp_past02', 'pay_rzp_past02', now() - interval '5 days', now() - interval '5 days'),
('ord-past-03', 'demo-attendee', 'evt-past-aer-02', 'club-aer', 'tier-past-aer-ga', NULL, 'ticket', 'confirmed', 1, 199900, 204618, 19990, 4718, 179910, NULL, 0, 'NEHA20', 'order_rzp_past03', 'pay_rzp_past03', now() - interval '8 days', now() - interval '8 days'),
('ord-past-04', 'attendee-06', 'evt-past-aer-02', 'club-aer', 'tier-past-aer-ga', NULL, 'ticket', 'confirmed', 2, 199900, 409235, 39980, 9435, 359820, NULL, 0, NULL, 'order_rzp_past04', 'pay_rzp_past04', now() - interval '8 days', now() - interval '8 days'),
('ord-past-05', 'attendee-09', 'evt-past-pali-03', NULL, 'tier-past-pali-ga', NULL, 'ticket', 'confirmed', 2, 149900, 306875, 29980, 7075, 269820, NULL, 0, NULL, 'order_rzp_past05', 'pay_rzp_past05', now() - interval '11 days', now() - interval '11 days')
ON CONFLICT (id) DO NOTHING;

-- 12. Tickets (41 QR tickets across upcoming & past events, including valid & checked_in)
INSERT INTO tickets (id, order_id, event_id, tier_id, attendee_name, attendee_email, attendee_phone, qr_code, status, checked_in_at, checked_in_by) VALUES
('tkt-01', 'ord-demo-01', 'evt-kittysu-neon', 'tier-kittysu-ga', 'Aarav Mehta', 'aarav@afterhours.in', '+919820110001', 'AH1.tkt-01.evt-kittysu-neon.c9ea25b694adfbd67ff3a1bd4540d2e8b21b3436e58c29e19da4a64c847d5449', 'valid', NULL, NULL),
('tkt-02', 'ord-demo-01', 'evt-kittysu-neon', 'tier-kittysu-ga', 'Riya Mehta', 'riya@afterhours.in', '+919820110099', 'AH1.tkt-02.evt-kittysu-neon.55c79295b2eb030238aff263af4b260fb1e4f6f23e30e44dd749188b80109321', 'valid', NULL, NULL),
('tkt-03', 'ord-demo-02', 'evt-hp-pali-terrace', 'tier-hp-pali-ga', 'Aarav Mehta', 'aarav@afterhours.in', '+919820110001', 'AH1.tkt-03.evt-hp-pali-terrace.3b634dc672b84a063bee8c48d6ff71fc6a806320a42edbd36b7e75d4ca7711ea', 'valid', NULL, NULL),
('tkt-04', 'ord-demo-04', 'evt-hp-powai-founders', 'tier-hp-powai-free', 'Aarav Mehta', 'aarav@afterhours.in', '+919820110001', 'AH1.tkt-04.evt-hp-powai-founders.47442d120664cfe8b1b92e717375f3977e598e34ef55310a5b8b4e4bc361d977', 'valid', NULL, NULL),
('tkt-05', 'ord-vip-01', 'evt-kittysu-neon', NULL, 'Rishi Merchant (VIP Table)', 'rishi@afterhours.in', '+919820770024', 'AH1.tkt-05.evt-kittysu-neon.6a6e7ebf3ab0fb4628dcc037d816d3890372e254a3396a205134cb2b7e18beec', 'valid', NULL, NULL),
('tkt-06', 'ord-vip-02', 'evt-aer-sundowner', NULL, 'Ishaan Bajaj (VIP Cabana)', 'ishaan@afterhours.in', '+919820770006', 'AH1.tkt-06.evt-aer-sundowner.8b9841c8a46865455398a6b9c6f0656ca6c75435fc8dd5b40a51b9dbf071fbbd', 'valid', NULL, NULL),
('tkt-07', 'ord-05', 'evt-kittysu-neon', 'tier-kittysu-eb', 'Reyansh Kulkarni', NULL, '+919820770002', 'AH1.tkt-07.evt-kittysu-neon.fafa74fa7b6d57570b98db0bd4fef2f51c09af99176dbbce221003ce8f7d515e', 'valid', NULL, NULL),
('tkt-08', 'ord-05', 'evt-kittysu-neon', 'tier-kittysu-eb', 'Reyansh Guest', NULL, NULL, 'AH1.tkt-08.evt-kittysu-neon.6aae3e138358acba170bea550851868b3781f886db1f7c6af2131f6d9b11d6a6', 'valid', NULL, NULL),
('tkt-09', 'ord-06', 'evt-kittysu-neon', 'tier-kittysu-vip', 'Kian Shah', NULL, '+919820770004', 'AH1.tkt-09.evt-kittysu-neon.b7e505e9923ddf07f01a64b53e0ffc58e8500052b0ada67cb10088944091c65d', 'valid', NULL, NULL),
('tkt-10', 'ord-06', 'evt-kittysu-neon', 'tier-kittysu-vip', 'Kian Guest', NULL, NULL, 'AH1.tkt-10.evt-kittysu-neon.0d5433870e442826cf1ebc6c0a31b5fd8a2963944deb536a34b3b4816a04892f', 'valid', NULL, NULL),
('tkt-11', 'ord-07', 'evt-aer-sundowner', 'tier-aer-ga', 'Ishaan Bajaj', NULL, '+919820770006', 'AH1.tkt-11.evt-aer-sundowner.d4cc0974701c4bdc054733c753033bd1df7ddea7afd81c6eeac6440db5d235b5', 'valid', NULL, NULL),
('tkt-12', 'ord-07', 'evt-aer-sundowner', 'tier-aer-ga', 'Ishaan Guest', NULL, NULL, 'AH1.tkt-12.evt-aer-sundowner.7f457d70ef927a5619aeef33a84e836220fabc0116bbaa3c231f6d4ac7966fa6', 'valid', NULL, NULL),
('tkt-13', 'ord-08', 'evt-aer-sundowner', 'tier-aer-vip', 'Kiara Narang', NULL, '+919820770007', 'AH1.tkt-13.evt-aer-sundowner.2190110650d42b0ecd3ff71685ebf0b9d2d5e216170e8ef2d00cb4483762f921', 'valid', NULL, NULL),
('tkt-14', 'ord-09', 'evt-antisocial-sub', 'tier-anti-ga', 'Pratham Roy', NULL, '+919820770008', 'AH1.tkt-14.evt-antisocial-sub.79475e661e99dbdc7f6d326499b1a46c2117c9223e7883aeb213409ac2c7d317', 'valid', NULL, NULL),
('tkt-15', 'ord-09', 'evt-antisocial-sub', 'tier-anti-ga', 'Pratham Guest 1', NULL, NULL, 'AH1.tkt-15.evt-antisocial-sub.77560644ec8034d3150c348b969dfadf440fb32da2422c78071bde3efb1728ce', 'valid', NULL, NULL),
('tkt-16', 'ord-09', 'evt-antisocial-sub', 'tier-anti-ga', 'Pratham Guest 2', NULL, NULL, 'AH1.tkt-16.evt-antisocial-sub.1d624931ac60e6f87e490f3e32b06f65a97a88069a4291fd11baea2c4d6ae7c5', 'valid', NULL, NULL),
('tkt-17', 'ord-10', 'evt-parel-fest', 'tier-fest-ga', 'Nisha Vora', NULL, '+919820770009', 'AH1.tkt-17.evt-parel-fest.ea8d964fa54448866dce4b40b698c563ae22fd00ba531a14c67f9e834daa429d', 'valid', NULL, NULL),
('tkt-18', 'ord-10', 'evt-parel-fest', 'tier-fest-ga', 'Nisha Guest', NULL, NULL, 'AH1.tkt-18.evt-parel-fest.eace99338f18d83e9ae6060fbb761c6ebd55fd1dc0ae4a2bf931330144fc7be8', 'valid', NULL, NULL),
('tkt-19', 'ord-11', 'evt-parel-fest', 'tier-fest-vip', 'Shaurya Goel', NULL, '+919820770010', 'AH1.tkt-19.evt-parel-fest.41efd9c7fd99e896b1fae3e0e31785179a8e405585e95d955599ab03ef518cfd', 'valid', NULL, NULL),
('tkt-20', 'ord-11', 'evt-parel-fest', 'tier-fest-vip', 'Shaurya Guest', NULL, NULL, 'AH1.tkt-20.evt-parel-fest.5136ef3624f6054519a3b56e92a930f3ec59c16b4ad7431dfab88b34f83fab11', 'valid', NULL, NULL),
('tkt-21', 'ord-12', 'evt-juhu-pool', 'tier-juhu-pool-ga', 'Anvi Modi', NULL, '+919820770011', 'AH1.tkt-21.evt-juhu-pool.45a3aaeae75eea19424c9d66aefa87f4bf5a7d46f43fb19bcfa04b6be2b8ce8e', 'valid', NULL, NULL),
('tkt-22', 'ord-12', 'evt-juhu-pool', 'tier-juhu-pool-ga', 'Anvi Guest', NULL, NULL, 'AH1.tkt-22.evt-juhu-pool.4376dfa62ffae8aae690f0335cf05e7c8362ec171a35833bdc9b6a6f41945109', 'valid', NULL, NULL),
('tkt-23', 'ord-13', 'evt-powai-fest', 'tier-powai-stu', 'Vedant Tiwari', NULL, '+919820770012', 'AH1.tkt-23.evt-powai-fest.36461aedf1ce35dcf65e9f5223cb119bb1dd449f84af8fe666896833a4a038dc', 'valid', NULL, NULL),
('tkt-24', 'ord-13', 'evt-powai-fest', 'tier-powai-stu', 'Vedant Guest 1', NULL, NULL, 'AH1.tkt-24.evt-powai-fest.0bed8039e57c3661424ecd12545ea1b631dd7e3ccac7c842a21762a0e7a1ef59', 'valid', NULL, NULL),
('tkt-25', 'ord-13', 'evt-powai-fest', 'tier-powai-stu', 'Vedant Guest 2', NULL, NULL, 'AH1.tkt-25.evt-powai-fest.64f1a27586f4361fb9f59b5a7126233668946f5f932cda51ff991f3ae111d8c2', 'valid', NULL, NULL),
('tkt-26', 'ord-13', 'evt-powai-fest', 'tier-powai-stu', 'Vedant Guest 3', NULL, NULL, 'AH1.tkt-26.evt-powai-fest.0966750a4d38c63c933b3d71f2e1e9f78ea0924f955ba78128de55fe13d18ca1', 'valid', NULL, NULL),
('tkt-27', 'ord-14', 'evt-escobar-afro', 'tier-escobar-ga', 'Saisha Chopra', NULL, '+919820770013', 'AH1.tkt-27.evt-escobar-afro.98a6b9e8d001d55e2498c6d1e8c85a2bf3f5b21b1fab913488ffc8dda1b3447b', 'valid', NULL, NULL),
('tkt-28', 'ord-14', 'evt-escobar-afro', 'tier-escobar-ga', 'Saisha Guest', NULL, NULL, 'AH1.tkt-28.evt-escobar-afro.9bfb81f7522bafda220453dabb3ff979c3b6580601d9bddb5a772f8fd44ae22e', 'valid', NULL, NULL),
('tkt-29', 'ord-15', 'evt-trilogy-bolly', 'tier-trilogy-ga', 'Aryan Jadhav', NULL, '+919820770014', 'AH1.tkt-29.evt-trilogy-bolly.42d50d62d416a4991d02a27334e39b481494b7e3f7b7a528956853c60d66abe9', 'valid', NULL, NULL),
('tkt-30', 'ord-15', 'evt-trilogy-bolly', 'tier-trilogy-ga', 'Aryan Guest', NULL, NULL, 'AH1.tkt-30.evt-trilogy-bolly.0d348a952373724f480325f612f242e07bad983f854b7cb4c02d73623bfe35b8', 'valid', NULL, NULL),
('tkt-31', 'ord-16', 'evt-bonobo-disco', 'tier-bonobo-rsvp', 'Tanya Suri', NULL, '+919820770015', 'AH1.tkt-31.evt-bonobo-disco.614eef6f8ad84b0dae6f338e5d498a5aed624fe4463e533c270488e5e465ea30', 'valid', NULL, NULL),
('tkt-32', 'ord-16', 'evt-bonobo-disco', 'tier-bonobo-rsvp', 'Tanya Guest', NULL, NULL, 'AH1.tkt-32.evt-bonobo-disco.7a354f4c66b5e562dcef9ff543f0663a2dfa7cf0d81c26729cc7e2568f155934', 'valid', NULL, NULL),
('tkt-33', 'ord-17', 'evt-hp-colaba-loft', 'tier-hp-colaba-ga', 'Dhruv Lalwani', NULL, '+919820770016', 'AH1.tkt-33.evt-hp-colaba-loft.23c5570253ca18ffa243e6a8ec3450d39a0bae5d9326c568ef381e7482c6a695', 'valid', NULL, NULL),
('tkt-34', 'ord-17', 'evt-hp-colaba-loft', 'tier-hp-colaba-ga', 'Dhruv Guest', NULL, NULL, 'AH1.tkt-34.evt-hp-colaba-loft.92e7991cf433db2eadbfe509f88d8a02e20b0dc0986179123ac717f23cb2e50e', 'valid', NULL, NULL),
('tkt-35', 'ord-18', 'evt-hp-chapel-road', 'tier-hp-chapel-ga', 'Ria Bhardwaj', NULL, '+919820770017', 'AH1.tkt-35.evt-hp-chapel-road.317b9e819886d00cbc61ca57ca16f2fe79881f1582f3f6b914422883dd3dcf9c', 'valid', NULL, NULL),
('tkt-36', 'ord-18', 'evt-hp-chapel-road', 'tier-hp-chapel-ga', 'Ria Guest', NULL, NULL, 'AH1.tkt-36.evt-hp-chapel-road.9187200af0c86dc82f52c43a867159014f27d6241be51bbeda5fc84c4d68f3dc', 'valid', NULL, NULL),
-- Past checked-in tickets
('tkt-37', 'ord-past-01', 'evt-past-kittysu-01', 'tier-past-kittysu-ga', 'Aarav Mehta', 'aarav@afterhours.in', '+919820110001', 'AH1.tkt-37.evt-past-kittysu-01.f6013426f8dbae8d1a64b953f7ccf6d24f695467c0173636b45d9d87b1335a22', 'checked_in', now() - interval '3 days', 'demo-staff'),
('tkt-38', 'ord-past-01', 'evt-past-kittysu-01', 'tier-past-kittysu-ga', 'Riya Mehta', NULL, NULL, 'AH1.tkt-38.evt-past-kittysu-01.90b5b8668abb0d97a80c5cc2333a20d274c78ed11c05ea40cc5e5336e4d8f659', 'checked_in', now() - interval '3 days', 'demo-staff'),
('tkt-39', 'ord-past-02', 'evt-past-kittysu-01', 'tier-past-kittysu-ga', 'Reyansh Kulkarni', NULL, '+919820770002', 'AH1.tkt-39.evt-past-kittysu-01.f055a2b86a7181965ec3e8bcd611ff29fa6860a2b8af6e87e1f948ce7b588729', 'checked_in', now() - interval '3 days', 'demo-staff'),
('tkt-40', 'ord-past-03', 'evt-past-aer-02', 'tier-past-aer-ga', 'Aarav Mehta', 'aarav@afterhours.in', '+919820110001', 'AH1.tkt-40.evt-past-aer-02.7eaefeefdfdd567f0f8b0c39baffbc927b4717830a6e9270ae0291d215981604', 'checked_in', now() - interval '6 days', 'staff-02'),
('tkt-41', 'ord-past-04', 'evt-past-aer-02', 'tier-past-aer-ga', 'Ishaan Bajaj', NULL, '+919820770006', 'AH1.tkt-41.evt-past-aer-02.f14b6efc42108e5979a6575bb4c88e1d8fc67d0d6e7ad6983e3a4d211b3e8e39', 'checked_in', now() - interval '6 days', 'staff-02'),
('tkt-42', 'ord-past-05', 'evt-past-pali-03', 'tier-past-pali-ga', 'Nisha Vora', NULL, '+919820770009', 'AH1.tkt-42.evt-past-pali-03.7957107ce1fe7fce80ab7b8c34b3aaf4ab9d0d67a0c7ef0575e40ac70f6368c6', 'checked_in', now() - interval '9 days', 'demo-host')
ON CONFLICT (id) DO NOTHING;

-- 13. Referrals
INSERT INTO referrals (id, promoter_id, order_id, event_id, commission_paise, status) VALUES
('ref-01', 'prom-01', 'ord-demo-01', 'evt-kittysu-neon', 20986, 'approved'),
('ref-02', 'prom-01', 'ord-vip-01', 'evt-kittysu-neon', 70000, 'approved'),
('ref-03', 'prom-01', 'ord-05', 'evt-kittysu-neon', 13986, 'approved'),
('ref-04', 'prom-01', 'ord-08', 'evt-aer-sundowner', 27993, 'approved'),
('ref-05', 'prom-01', 'ord-11', 'evt-parel-fest', 55986, 'approved'),
('ref-06', 'prom-01', 'ord-past-01', 'evt-past-kittysu-01', 20986, 'paid'),
('ref-07', 'prom-02', 'ord-06', 'evt-kittysu-neon', 34990, 'approved'),
('ref-08', 'prom-03', 'ord-07', 'evt-aer-sundowner', 23988, 'approved'),
('ref-09', 'prom-03', 'ord-past-03', 'evt-past-aer-02', 11994, 'paid'),
('ref-10', 'prom-07', 'ord-vip-02', 'evt-aer-sundowner', 84000, 'approved'),
('ref-11', 'prom-11', 'ord-09', 'evt-antisocial-sub', 17982, 'approved'),
('ref-12', 'prom-15', 'ord-10', 'evt-parel-fest', 17988, 'approved')
ON CONFLICT (id) DO NOTHING;

-- 14. Payouts (on_hold for upcoming events, processed for completed events)
INSERT INTO payouts (id, order_id, recipient_id, club_id, recipient_type, amount_paise, status, hold_until, transfer_id) VALUES
('pay-out-01', 'ord-demo-01', 'demo-club-owner', 'club-kitty-su', 'club', 263824, 'on_hold', now() + interval '2 days', NULL),
('pay-out-02', 'ord-demo-02', 'demo-host', NULL, 'organizer', 134910, 'on_hold', now() + interval '3 days', NULL),
('pay-out-03', 'ord-vip-01', 'demo-club-owner', 'club-kitty-su', 'club', 880000, 'on_hold', now() + interval '2 days', NULL),
('pay-out-04', 'ord-vip-02', 'demo-club-owner', 'club-aer', 'club', 1080000, 'on_hold', now() + interval '3 days', NULL),
('pay-out-05', 'ord-09', 'club-owner-04', 'club-antisocial', 'club', 269730, 'on_hold', now() + interval '4 days', NULL),
('pay-out-06', 'ord-past-01', 'demo-club-owner', 'club-kitty-su', 'club', 263824, 'processed', now() - interval '2 days', 'trf_rzp_past01'),
('pay-out-07', 'ord-past-03', 'demo-club-owner', 'club-aer', 'club', 179910, 'processed', now() - interval '5 days', 'trf_rzp_past03'),
('pay-out-08', 'ord-past-05', 'demo-host', NULL, 'organizer', 269820, 'processed', now() - interval '8 days', 'trf_rzp_past05')
ON CONFLICT (id) DO NOTHING;

-- 15. Reviews (for past events & clubs)
INSERT INTO reviews (id, user_id, event_id, club_id, rating, comment) VALUES
('rev-01', 'demo-attendee', 'evt-past-kittysu-01', 'club-kitty-su', 5, 'Funktion-One sound was crystal clear and door check-in took under 10 seconds.'),
('rev-02', 'attendee-02', 'evt-past-kittysu-01', 'club-kitty-su', 5, 'Insane laser production and zero crowding around the main bar.'),
('rev-03', 'demo-attendee', 'evt-past-aer-02', 'club-aer', 5, 'Unbeatable Worli sunset skyline and smooth VIP deck service.'),
('rev-04', 'attendee-06', 'evt-past-aer-02', 'club-aer', 4, 'Gorgeous cocktails and chill crowd; gets windy after midnight.'),
('rev-05', 'attendee-09', 'evt-past-pali-03', NULL, 5, 'Best intimate house party in Bandra. Vinyl selectors killed it till 2 AM.'),
('rev-06', 'attendee-13', NULL, 'club-escobar', 4, 'Great Afrobeat Fridays on the Linking Road terrace.'),
('rev-07', 'attendee-14', NULL, 'club-trilogy', 4, 'High-energy Bollywood Saturdays right by Juhu beach.'),
('rev-08', 'attendee-15', NULL, 'club-bonobo', 5, 'Always effortless vibes and great disco selectors.'),
('rev-09', 'attendee-08', NULL, 'club-antisocial', 5, 'Hands down Mumbai''s best underground sound system.')
ON CONFLICT (id) DO NOTHING;

-- 16. Reports (Trust & Safety)
INSERT INTO reports (id, reporter_id, event_id, club_id, target_user_id, reason, details, status) VALUES
('rep-01', 'attendee-18', 'evt-hp-worli-penthouse', NULL, 'host-07', 'Unverified address listing', 'Wanted to double-check penthouse capacity and safety exits before paying.', 'open'),
('rep-02', 'attendee-20', 'evt-powai-fest', NULL, NULL, 'Duplicate promo flyer', 'Saw an unofficial Instagram page reselling student passes above face value.', 'investigating'),
('rep-03', 'attendee-11', NULL, 'club-trilogy', NULL, 'Dress code confusion', 'Gate asked for closed shoes despite casual listing.', 'resolved')
ON CONFLICT (id) DO NOTHING;

-- 17. Follows & Favorites
INSERT INTO follows (id, user_id, target_profile_id, club_id) VALUES
('fol-01', 'demo-attendee', 'demo-host', NULL),
('fol-02', 'demo-attendee', NULL, 'club-kitty-su'),
('fol-03', 'demo-attendee', NULL, 'club-aer'),
('fol-04', 'demo-attendee', NULL, 'club-antisocial'),
('fol-05', 'attendee-02', 'demo-host', NULL),
('fol-06', 'attendee-06', NULL, 'club-aer')
ON CONFLICT (id) DO NOTHING;

INSERT INTO favorites (user_id, event_id) VALUES
('demo-attendee', 'evt-aer-sundowner'),
('demo-attendee', 'evt-parel-fest'),
('demo-attendee', 'evt-hp-colaba-loft'),
('attendee-02', 'evt-kittysu-neon'),
('attendee-06', 'evt-juhu-pool')
ON CONFLICT DO NOTHING;

-- 18. Notifications
INSERT INTO notifications (id, user_id, title, body, kind, link) VALUES
('notif-01', 'demo-attendee', 'Tickets confirmed for Kitty Su', 'Your 2 General Admission QR passes for Neon Frequencies are ready.', 'ticket', '/account/tickets'),
('notif-02', 'demo-attendee', 'Pali Hill address unlocked', 'Ananya Verma approved your spot. View the exact Zig Zag Road penthouse address.', 'approval', '/events/pali-hill-rooftop-afterhours'),
('notif-03', 'demo-host', '2 new guestlist requests', 'Reyansh Kulkarni & Myrah Dsouza requested spots for Pali Hill Rooftop Afterhours.', 'approval', '/host/approvals'),
('notif-04', 'demo-club-owner', 'Payout settled: ₹2,638.24', 'Razorpay transfer trf_rzp_past01 for Afterdark Rituals Vol. 11 is processed.', 'payout', '/club/payouts'),
('notif-05', 'demo-promoter', 'New VIP referral commission', 'You earned ₹700.00 from Rishi Merchant''s VIP Booth booking at Kitty Su.', 'payout', '/promoter'),
('notif-06', 'demo-admin', '1 open safety report', 'Review report rep-01 on Worli Sea-Link Penthouse 42.', 'system', '/admin/reports')
ON CONFLICT (id) DO NOTHING;

-- 19. Audit Logs
INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, metadata) VALUES
('demo-admin', 'club.verified', 'club', 'club-kitty-su', '{"area":"Andheri"}'::jsonb),
('demo-admin', 'club.verified', 'club', 'club-aer', '{"area":"Worli"}'::jsonb),
('demo-host', 'event.published', 'event', 'evt-hp-pali-terrace', '{"is_private":true}'::jsonb),
('demo-club-owner', 'payout.settled', 'payout', 'pay-out-06', '{"amount_paise":263824}'::jsonb),
('demo-staff', 'ticket.checked_in', 'ticket', 'tkt-37', '{"event_id":"evt-past-kittysu-01"}'::jsonb);
