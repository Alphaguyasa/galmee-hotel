# ROADMAP: Galmee Hotel

Build order: M-next first, then M-after, then the remaining open items below.

## M-next: Tier 1 close-out

- [x] Checkout receipt layout (folio: nights, charges, payments)
- [x] Print + Telegram receipt flow
- [x] Telegram-to-reception message on each booking request (room type, Ethiopian dates, guest note, in the hotel's language)
- [x] SMS confirmation to guest on confirm (queued in the hotel's language; delivered once the notifications sender is live)

## M-after: Tier 2 and 3

- [x] Offline queue for stay payments and extra charges (wait on the phone, sync chip, sent once when back online)
- [x] Owners see payments and charges still waiting on reception phones, and entries the server refused (home screen)
- [x] Offline check-in
- [x] Rate plan management screen: extra named rates per room type (holiday season, company, long stay), chosen at booking or made the usual rate for a season
- [x] New stay shows the nightly rate it will get before saving (typed, chosen, season covering the arrival night or usual) and the total for the nights
- [x] The website shows season rates next to the usual rate: running and coming seasons under each room (name, price a night, Ethiopian dates), past ones hidden
- [x] Season dates on a rate, so it applies by itself between two dates
- [x] Next 12 weeks: rooms booked, the same Ethiopian week last year and a forecast per week; busy weeks (85%+) and quiet weeks (35% or less) flagged with what to do
- [x] Season calendar: every night of an Ethiopian year shaded by how full it was, the week around New Year, Meskel, Genna, Timket and Adwa, and month averages
- [x] Monthly occupancy and revenue report, CSV (any past Ethiopian month, CSV carries Ethiopian dates)
- [x] Company/credit statements on the shared credit ledger
- [x] Printed A4 statement of account per company or guest, for this month, last month, any dates or everything
- [x] Staff invite and role gates
- [x] Export all tenant data to Excel

## Front desk

- [x] Night audit: close the hotel day, flag no-shows, guests past check-out and guests who owe, print the night report (58 or 80 mm)
- [x] Website booking requests capped at 150 per hotel per day
- [x] Guest register for the police: check-in asks coming from, going to and purpose (with recent answers); any night's register prints on A4 landscape, each print logged
- [x] ID photo at check-in (private, owner/manager view only, logged)
- [x] Masked ID numbers in the guest book for reception
- [x] ID photos deleted a year after checkout
- [x] Breakfast list for the kitchen: who slept here last night, room by room, adults and children, who leaves today; any past morning; 58 or 80 mm print
- [x] Housekeeping sheet for the cleaners (room board → Housekeeping sheet): today's rooms most urgent first (needed for an arrival, guest leaving today, dirty, stay-over to tidy), no guest names, 58 or 80 mm print
- [ ] Breakfast list sent to the kitchen's Telegram at 6:00 each morning when anyone stayed the night (Setup has the kitchen chat and the list is queued each morning; it leaves once the Telegram sender is switched on)

Not planned for now: bar/restaurant stock. Extra charges (food, laundry) cover it.

## M-polish: everyday details

- [x] Every check-in, check-out and rate-season day is picked in the Ethiopian calendar (day, month, year), on the front desk and the public booking page; a day before the allowed first day is flagged; optional season days start empty and can be cleared
- [x] Guest register night and guest statement from/to days are picked in the Ethiopian calendar too (statement days stay optional)

## M-desk: The front desk every day

- [x] Telebirr deposit to hold a reservation: ask from the stay (amount, code and deadline go to the guest by SMS once the sender is on), confirm with the transaction number (it becomes a payment on the stay), stop waiting; unpaid ones release the room by themselves; all open deposits listed under Requests; the hotel's Telebirr number, usual amount and hours in Setup
- [x] Transaction number asked for when a guest pays by Telebirr, CBE Birr or bank
- [x] Correct a guest's name or phone (owner and managers)
- [x] What was typed stays in every form when something is refused
- [x] Room board, guest statement and the import's phone check read every row, however many there are
- [x] Today at the desk: who leaves and what they still owe, who arrives (deposit paid, room not clean yet, expected earlier and never came), who comes tomorrow, each with a call button
- [x] Longer or shorter stay, and move a guest to another room, without cancelling, with a log of what was changed
- [x] Cash of the day for a shift hand-over: by payment method and by person, with signature lines on paper; reception sees only its own
- [x] Registration card to print and sign at check-in, filled from the stay, with lines for what is not known yet
- [x] Subscription page for owner and manager, and a note under the header when a payment is due. Payment steps show once `GALMEE_PAY_TO` is set

## M0: Foundation (shared pattern for all Galmee products)

- [x] Next.js App Router + TS + Tailwind + shadcn/ui scaffold; `npm run build` passes
- [x] PWA manifest, icons, offline shell; installs from Android Chrome
- [x] Supabase client (`@supabase/ssr`) with `.env.example` values; middleware session refresh
- [x] Auth: sign up, log in, log out; after first signup call `create_tenant` (vertical `hotel`)
- [x] next-intl with `am`, `om`, `en`; language switcher; Ethiopic-friendly font (Noto Sans Ethiopic)
- [x] Ethiopian calendar date display helper + tests
- [x] App shell: bottom navigation on mobile, sidebar on desktop, tenant name and logo
- [x] Staff management (owner only): invite staff, set role
- [x] Generated Supabase TypeScript types committed

## M1: Core screens

- [x] Customers: list, search by name/phone, detail with balance
- [x] Payments and credit: record payment, credit statement
- [x] Reports: today / this week / this Ethiopian month; export CSV
- [x] Offline queue for the main money action with sync status indicator

## M2: Galmee Hotel features

- [x] Room board: grid of rooms by day, colour by status
- [x] Check-in / check-out
- [x] Guest register
- [x] Extra charges (food, laundry)
- [x] Daily occupancy and income
- [x] Public one-page website with booking request form
- [x] Migration: ht_rooms
- [x] Migration: ht_room_types
- [x] Migration: ht_rate_plans
- [x] Migration: ht_stays
- [x] Migration: ht_stay_charges
- [x] Migration: ht_booking_requests
- [x] Stays use core `bookings` (resource = room): the exclusion constraint already blocks double booking
- [x] `ht_check_out` totals charges and payments
- [x] Public booking requests via an anon-insert-only table with rate limiting

## M3: Notifications

- [ ] Telegram to reception for each website booking request
- [ ] SMS confirmation to guest (one template, sent on confirm; no scheduling)
- [ ] Edge Function reads `notifications` queue and sends (needs AfroMessage/Telegram keys: ask in the decision log)

## M4: Demo ready

- [x] Demo tenant "Galmee Hotel Demo" with data: A 20-room guesthouse, 3 room types, 2 weeks of stays
- [ ] Demo login documented in the decision log for Alpha (password set by Alpha, never committed)
- [x] 5-minute demo path works on a phone in airplane mode for the main action ([docs/DEMO.md](docs/DEMO.md)): the stay opens from the saved copy, a payment waits on the phone, stays visible with the balance it will leave after a reload, and is sent once when the internet is back
- [ ] Amharic and Afaan Oromo text reviewed list in the decision log for Alpha (native speaker)

## M5: Client ready

- [x] Receipt printing (58/80 mm thermal) and Telegram receipt (share to Telegram from the receipt screen)
- [x] Data import from Excel/CSV
- [x] Export all tenant data to Excel
- [x] Error monitoring hook (Sentry, DSN via env)
- [x] README: setup, env vars, deploy steps

## Q: Quality and security baseline (do these inside M0 and M1, not after)

- [x] `docs/DESIGN.md` written per the frontend guidelines (palette, type with Ethiopic support, layout wireframes, reviewed against generic defaults)
- [x] Tailwind theme tokens and `next/font` fonts from DESIGN.md
- [x] `server-only` Data Access Layer in `src/server/dal/`; every Server Action validates with zod and re-checks auth + role
- [x] Security headers and CSP with nonce (the security guidelines section 5)
- [x] Cross-tenant RLS test extended to this product's tables and passing
- [x] Playwright screenshot script for 360 px and 1280 px
- [x] `npm audit` clean, Dependabot active
- [x] Self-audit (the security guidelines section 9) recorded in the dev log
- [x] Public "Your data and Galmee" page (`/trust`, am/om/en): whose data it is, who sees it (guest ID photos deleted a year after the stay), payments that cannot be edited, payments and check-ins without network, leaving with your data, how to report a problem; each sentence is shown only when the feature behind it has shipped here (claims checklist checked by tests). `/.well-known/security.txt`; link on the login and sign-up pages
- [x] Lost and found: log what guests leave behind (what, where, whose stay), tell the guest once by Telegram or SMS ("we found your ..."), close as collected, or given away by the owner or a manager after 30 days
- [x] Screen theme: Light, Dark or follow the phone (at the end of home on a phone, in the side bar on wide screens); kept per browser and painted by the server, so there is no flash; dark colours pass WCAG AA (contrast test, and axe in both themes in the screenshots script)
- [x] The phone's address bar follows the chosen screen theme (the header colour in light and in dark, both with media queries when following the phone)

## M-front: fewer mistakes at the desk

- [x] Another room for the same guest in one tap: same name and days, a free room of the same kind; the stay page lists the guest's other rooms and what they owe together
- [x] Payments of a stay are listed with day, time, method and transaction number
- [x] Mark a room clean without network: it waits on the phone and leaves the list at once
- [x] An unpaid hotel is read-only: payments, charges and check-in say why, and what waited offline is kept and sent once it is paid
- [x] A record that does not exist shows a clear page inside the app, with the navigation still there
- [x] Take back a payment recorded by mistake, with a reason: the bill, daily cash and reports are right again
- [x] Who owes the hotel: the number of guests and the total on the guest list, one tap to see them, the biggest first
- [x] Lists that are never silently cut: the guest list says when it shows only the first hundred, and a company's page and statement cover all its stays
- [x] A page for each room, one tap from the board: who is in it, who is coming, who had it before, and who had it on a given day; a guest who changed rooms counts in each room only for the nights slept there
- [x] For the guests: Wi-Fi, breakfast and when to leave the room, kept once in the settings; as a welcome text for each guest and as a printed card for the rooms with a code the phone camera reads.
- [x] Undo a check-out made by mistake, on the same day, with a reason: the guest is in the room again, the bill is open, and what was left on credit is taken off.
- [x] Take back a payment on a guest's balance that was written down by mistake; the printed statement leaves the mistake out.

- [x] Which rooms are free, from one day to another: a page from the board with the free rooms of each kind, what they cost in all, how many nights are possible when none is free for the whole stay, a booking in one tap, and the offer as a text to send to the guest
- [x] Several rooms for one guest in one booking (a wedding, a bus, a workshop): tick the free rooms, one name, the price together; a room somebody else took in the meantime is named and the others stay booked; sending twice never books twice
- [x] One payment for all rooms of a guest: a part goes to each room's bill, never more than is owed
- [x] The booking as a text for the guest (days, room, price, how to pay the deposit, address), opened as an SMS or in the share menu; it works without any paid message service
- [x] One bill for all rooms of a guest, to print or to share: each room with its nights, extras and payments, and what is owed together
- [x] A guest who was here before is recognised while the name or phone is typed: when they last came and what they still owe, and one tap puts the stay on their own page instead of a second one
- [x] One more night in one tap for a guest in the house, with the price; when the room is promised to someone else the page says from when, and shows other free rooms
- [x] Each website request says at once whether a room is free on those days, another kind when the one asked for is not, and the price; the answer to the guest is written and opens as an SMS or in the share menu
- [x] What the rooms earned, for the days of any report: per kind of room how full it was and the average price of a night, and which way of booking (walked in, phone, website) brings the money
- [x] Payments: all that is owed in one tap, and the change to give back for cash
- [x] The extras a hotel charges again and again (water, laundry) fill the charge form in one tap, at the newest price

## M-offline: a phone that opens anywhere, and a phone that is shared

- [x] Every screen a person opened by tapping also opens without a network, with its scripts, and so do the stays on the room board, even if nobody opened them; until now only a screen loaded whole was kept, so a tapped one could answer "no internet" during a power cut
- [x] Log out removes the kept screens from the phone, also those of anyone who was logged in there before, and waits until everything recorded without a network is sent, so it never goes out under the next person's name
- [x] A broken connection never throws away what was typed in a form: the text stays, and the screen says whether it was sent or may already be saved

## M-reach: a word to the guest from the hotel's own phone

- [x] Who comes tomorrow, who was expected and did not come, and who left with a balance: the messages are written in the guest's language and open in the SMS app one tap at a time, one per guest with all the rooms in it; the list remembers who was written to

## M-office: papers for the accountant

- [x] The days of any report as an Excel file for the accountant: rooms sold and money taken in by day and way of paying, every payment with its transaction number (payments taken back as minus), and what each kind of room earned
- [x] A proforma for an office or an NGO: started from the free rooms with their prices, or empty; own lines such as a hall or lunch, VAT left out, added or already in the price, how long it is valid, the TIN and conditions remembered; on A4 in any of the three languages, as PDF or as text

## M-drawer: money that leaves the drawer without a sale

- [x] Expenses, what the owner took, what went to the bank and change put in are written down when they happen; a wrong one is struck out with a reason; expenses of the month by kind for owner and manager
- [x] The cash of the day takes them off in one figure and says how it was worked out, per person too, also on the printed closing sheet; everybody who only sees their own money sees their own moves
- [x] In the Excel export
- [x] The owner's copy of everything also has the stays that were changed, check-outs undone, deposits, payments taken back, things left behind and the dates of season rates

## M-group: a group at the desk

- [x] All rooms of a group checked in from one sheet: the document once, another number where somebody else answers for a room; works without a network like a single check-in; a room that is refused is named and the others are in
- [x] Paid rooms of a group closed together, straight to the one bill for all of them; rooms that still owe are named and stay open
- [x] Texts and papers in the language the guest reads, whatever the screen is in: booking text, welcome text, receipt, bill for all rooms, registration card, room card, statement of account; in English every day also stands in the guest's own calendar
- [x] A proforma from rooms that are booked already, for the office that pays: its name, the days, rooms of one kind on one line
- [x] The desk list of the day on paper (who leaves and owes, who comes, phone numbers), for the shift and for when the power is out
- [x] Setting up in minutes: a whole floor of rooms typed in one go ("101-110, 201"), shown before it is saved; a room or a kind of room typed wrong is corrected (number, floor, kind, name, beds), and each kind has its text on the website
- [x] Something to repair in a room: written on the room's page, closed for guests if need be, and on the housekeeping sheet every day until it is done
- [ ] A waiting list for full days: name, days and phone; it shows for whom a room is free now, and one tap books it. The screens are ready and appear once the change is in the database
- [ ] The number of people on a stay can be changed (breakfast list, registration card). The screens are ready and appear once the change is in the database
