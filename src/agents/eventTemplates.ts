import { EventType, Priority } from "@/lib/schemas";

export interface EventDomainBlueprint {
  label: string;
  defaultVenueStyle: string;
  budgetWeights: { category: string; percentage: number; rationale: string }[];
  tasks: {
    id: string;
    title: string;
    description: string;
    owner: string;
    priority: Priority;
    dependencies: string[];
    phase: string;
    dueOffsetDays: number;
  }[];
  daySchedule: {
    id: string;
    title: string;
    startMinutes: number;
    durationMinutes: number;
    location: string;
    owner: string;
    category: string;
    description: string;
  }[];
  resources: { item: string; perGuestFactor: number; baseQty: number; category: string; unitCostCents: number }[];
  baseRisks: {
    description: string;
    severity: Priority;
    probability: "high" | "medium" | "low";
    mitigation: string;
    owner: string;
  }[];
}

export const EVENT_BLUEPRINTS: Record<EventType, EventDomainBlueprint> = {
  "college-fest": {
    label: "College Fest",
    defaultVenueStyle: "Campus auditorium, quad stage, and breakout activity zones",
    budgetWeights: [
      { category: "Stage, Sound & Lighting", percentage: 28, rationale: "Main quad AV rig, wireless mics, and stage trussing." },
      { category: "Hospitality & Catering", percentage: 24, rationale: "Food stalls, VIP refreshments, and hydration stations." },
      { category: "Artist / Speaker & Prizes", percentage: 20, rationale: "Headliner honorarium, competition prize pool, and trophies." },
      { category: "Marketing & Signage", percentage: 10, rationale: "Campus banners, wristbands, digital promos, and lanyards." },
      { category: "Operations & Security", percentage: 10, rationale: "Crowd barriers, volunteer kits, medical desk, and power backup." },
      { category: "Contingency Reserve", percentage: 8, rationale: "Weather cover, last-minute cable/generator rentals." },
    ],
    tasks: [
      { id: "T1", title: "Secure Campus Permits & Venue Lock", description: "Obtain administration approval, fire safety clearance, and reserve main quad and auditorium.", owner: "Fest Convener", priority: "critical", dependencies: [], phase: "Foundation", dueOffsetDays: 28 },
      { id: "T2", title: "Book Stage, Audio & Power Vendor", description: "Finalize sound engineer, lighting rig, LED backdrop, and backup generator contract.", owner: "Technical Lead", priority: "critical", dependencies: ["T1"], phase: "Production", dueOffsetDays: 21 },
      { id: "T3", title: "Confirm Guest Speakers & Talent", description: "Sign performance/speaker agreements, collect tech riders, and lock appearance slots.", owner: "Programming Head", priority: "high", dependencies: ["T1"], phase: "Programming", dueOffsetDays: 18 },
      { id: "T4", title: "Finalize Catering & Stall Layout", description: "Assign vendor stalls, verify food hygiene compliance, and set hydration points.", owner: "Hospitality Lead", priority: "high", dependencies: ["T1"], phase: "Logistics", dueOffsetDays: 14 },
      { id: "T5", title: "Launch Registration & Wristbands", description: "Open attendee check-in portal, print QR passes, and organize volunteer check-in desks.", owner: "Operations Lead", priority: "high", dependencies: ["T3"], phase: "Promotion", dueOffsetDays: 10 },
      { id: "T6", title: "Run Full Soundcheck & Safety Walk", description: "Execute AV line check, emergency exit audit, and volunteer briefing on-site.", owner: "Technical Lead", priority: "critical", dependencies: ["T2", "T4", "T5"], phase: "Readiness", dueOffsetDays: 1 },
    ],
    daySchedule: [
      { id: "S1", title: "Crew Load-In & AV Soundcheck", startMinutes: 8 * 60, durationMinutes: 90, location: "Main Quad Stage", owner: "Technical Lead", category: "Production", description: "Stage rigging check, wireless mic calibration, and safety sweep." },
      { id: "S2", title: "Gates Open & Wristband Check-In", startMinutes: 9 * 60 + 30, durationMinutes: 60, location: "North Entrance Gate", owner: "Operations Lead", category: "Registration", description: "QR pass scanning, welcome kit handout, and crowd flow management." },
      { id: "S3", title: "Opening Ceremony & Keynote", startMinutes: 10 * 60 + 30, durationMinutes: 75, location: "Main Auditorium", owner: "Fest Convener", category: "Program", description: "Welcome address, faculty remarks, and keynote session." },
      { id: "S4", title: "Inter-College Showcase & Workshops", startMinutes: 12 * 60, durationMinutes: 150, location: "Activity Zones A–C", owner: "Programming Head", category: "Program", description: "Concurrent competitions, maker booths, and lunch service." },
      { id: "S5", title: "Main Stage Cultural Finale", startMinutes: 15 * 60, durationMinutes: 150, location: "Main Quad Stage", owner: "Programming Head", category: "Entertainment", description: "Headliner performance, awards distribution, and closing remarks." },
      { id: "S6", title: "Venue Strike & Equipment Load-Out", startMinutes: 17 * 60 + 45, durationMinutes: 75, location: "Entire Campus Zone", owner: "Operations Lead", category: "Wrap-Up", description: "Vendor teardown, waste clearance, and final security sign-off." },
    ],
    resources: [
      { item: "Entry Wristbands & Lanyards", perGuestFactor: 1.1, baseQty: 25, category: "Marketing & Signage", unitCostCents: 120 },
      { item: "Hydration & Refreshment Packs", perGuestFactor: 1.5, baseQty: 20, category: "Hospitality & Catering", unitCostCents: 350 },
      { item: "Walkie-Talkie Crew Units", perGuestFactor: 0.04, baseQty: 8, category: "Operations & Security", unitCostCents: 2500 },
    ],
    baseRisks: [
      { description: "Outdoor stage weather disruption or sudden rain during peak showcase.", severity: "high", probability: "medium", mitigation: "Pre-book canopy tarps and keep Main Auditorium as an indoor rain-plan fallback.", owner: "Technical Lead" },
      { description: "Check-in bottleneck at entry gates exceeding 20-minute queue wait.", severity: "medium", probability: "high", mitigation: "Deploy 1 QR check-in lane per 120 guests with offline check-in roster backup.", owner: "Operations Lead" },
    ],
  },
  workshop: {
    label: "Workshop",
    defaultVenueStyle: "Collaborative studio room with modular seating and dual projection",
    budgetWeights: [
      { category: "Venue & AV Setup", percentage: 30, rationale: "Workshop room rental, projector/screen, high-speed Wi-Fi, and power strips." },
      { category: "Facilitator & Materials", percentage: 25, rationale: "Instructor fee, printed workbooks, kits, and whiteboard supplies." },
      { category: "Catering & Coffee Breaks", percentage: 25, rationale: "Morning coffee/tea service, working lunch, and afternoon snacks." },
      { category: "Attendee Comms & Kits", percentage: 12, rationale: "Name badges, certificates, and pre-read digital packs." },
      { category: "Contingency Reserve", percentage: 8, rationale: "Backup HDMI adapters, hotspot failover, and extra participant kits." },
    ],
    tasks: [
      { id: "T1", title: "Lock Workshop Space & Wi-Fi Capacity", description: "Verify seating configuration, power outlet density, and dedicated bandwidth.", owner: "Workshop Producer", priority: "critical", dependencies: [], phase: "Foundation", dueOffsetDays: 21 },
      { id: "T2", title: "Finalize Curriculum & Hands-On Exercises", description: "Approve slide deck, lab repository/workbook, and timing per module.", owner: "Lead Facilitator", priority: "critical", dependencies: ["T1"], phase: "Content", dueOffsetDays: 14 },
      { id: "T3", title: "Order Participant Kits & Printouts", description: "Procure notebooks, markers, sticky notes, and laminated reference sheets.", owner: "Logistics Coordinator", priority: "high", dependencies: ["T2"], phase: "Procurement", dueOffsetDays: 8 },
      { id: "T4", title: "Confirm Dietary-Safe Catering Menu", description: "Finalize coffee break schedule and allergy-labeled lunch boxes.", owner: "Logistics Coordinator", priority: "medium", dependencies: ["T1"], phase: "Hospitality", dueOffsetDays: 6 },
      { id: "T5", title: "Send Pre-Work Setup Instructions", description: "Email attendees arrival logistics and prerequisite software/tools checklist.", owner: "Workshop Producer", priority: "high", dependencies: ["T2"], phase: "Comms", dueOffsetDays: 4 },
      { id: "T6", title: "On-Site Tech & Table Setup", description: "Test projector audio, place power strips on every table, and stage kits.", owner: "Workshop Producer", priority: "critical", dependencies: ["T3", "T4", "T5"], phase: "Readiness", dueOffsetDays: 1 },
    ],
    daySchedule: [
      { id: "S1", title: "Room Setup & AV Test", startMinutes: 8 * 60 + 30, durationMinutes: 45, location: "Studio Room", owner: "Workshop Producer", category: "Setup", description: "Verify displays, Wi-Fi login cards, and power distribution." },
      { id: "S2", title: "Participant Check-In & Morning Coffee", startMinutes: 9 * 60 + 15, durationMinutes: 30, location: "Foyer", owner: "Logistics Coordinator", category: "Registration", description: "Badge pickup, kit distribution, and warm beverages." },
      { id: "S3", title: "Module 1: Core Concepts & Framing", startMinutes: 9 * 60 + 45, durationMinutes: 90, location: "Studio Room", owner: "Lead Facilitator", category: "Session", description: "Interactive walkthrough, baseline exercise, and group Q&A." },
      { id: "S4", title: "Networking Lunch Break", startMinutes: 11 * 60 + 30, durationMinutes: 60, location: "Dining Lounge", owner: "Logistics Coordinator", category: "Catering", description: "Buffet lunch with labeled dietary options." },
      { id: "S5", title: "Module 2: Applied Lab & Team Sprint", startMinutes: 12 * 60 + 30, durationMinutes: 120, location: "Studio Room", owner: "Lead Facilitator", category: "Session", description: "Guided hands-on build with mentor table rotations." },
      { id: "S6", title: "Demos, Feedback & Wrap-Up", startMinutes: 14 * 60 + 45, durationMinutes: 45, location: "Studio Room", owner: "Workshop Producer", category: "Closing", description: "Participant showcase, feedback survey, and certificate handoff." },
    ],
    resources: [
      { item: "Participant Lab Kits & Workbooks", perGuestFactor: 1, baseQty: 5, category: "Facilitator & Materials", unitCostCents: 900 },
      { item: "Coffee & Lunch Service Packs", perGuestFactor: 1, baseQty: 3, category: "Catering & Coffee Breaks", unitCostCents: 1800 },
    ],
    baseRisks: [
      { description: "Venue Wi-Fi saturation when all guests connect devices simultaneously.", severity: "high", probability: "medium", mitigation: "Provide pre-cached local assets on USB drives and keep 2 cellular 5G routers on standby.", owner: "Workshop Producer" },
      { description: "Hands-on lab module running behind schedule due to setup troubleshooting.", severity: "medium", probability: "high", mitigation: "Send setup instructions 4 days early and assign 1 roaming TA per 15 attendees.", owner: "Lead Facilitator" },
    ],
  },
  birthday: {
    label: "Birthday Celebration",
    defaultVenueStyle: "Private lounge or garden dining terrace with curated acoustic setup",
    budgetWeights: [
      { category: "Venue & Ambience", percentage: 28, rationale: "Private space rental, seating layout, and lighting mood." },
      { category: "Food, Drinks & Cake", percentage: 38, rationale: "Dinner menu, signature mocktails/beverages, and custom celebration cake." },
      { category: "Decor & Florals", percentage: 14, rationale: "Table centerpieces, photo backdrop, and custom signage." },
      { category: "Music & Entertainment", percentage: 12, rationale: "DJ/acoustic set, speaker rental, and party games." },
      { category: "Contingency Reserve", percentage: 8, rationale: "Extra guest buffer, valet/transport, and cake storage." },
    ],
    tasks: [
      { id: "T1", title: "Reserve Venue & Confirm Guest Capacity", description: "Lock private dining/lounge area and verify accessibility and parking.", owner: "Event Host", priority: "critical", dependencies: [], phase: "Foundation", dueOffsetDays: 21 },
      { id: "T2", title: "Send Invitations & Track RSVPs", description: "Distribute digital invites with RSVP deadline and dietary preference form.", owner: "Event Host", priority: "high", dependencies: ["T1"], phase: "Guest Experience", dueOffsetDays: 16 },
      { id: "T3", title: "Order Custom Cake & Catering Menu", description: "Confirm final headcount menu, allergies, and cake delivery window.", owner: "Catering Liaison", priority: "critical", dependencies: ["T2"], phase: "Hospitality", dueOffsetDays: 7 },
      { id: "T4", title: "Book Music & Photo Coverage", description: "Confirm playlist/DJ arrival time and designate photographer for key moments.", owner: "Entertainment Lead", priority: "medium", dependencies: ["T1"], phase: "Program", dueOffsetDays: 10 },
      { id: "T5", title: "Prepare Decor & Welcome Table", description: "Assemble floral accents, backdrop lighting, and party favor table.", owner: "Decor Lead", priority: "high", dependencies: ["T1"], phase: "Production", dueOffsetDays: 3 },
      { id: "T6", title: "Final Vendor Confirmation & Cake Check", description: "Reconfirm arrival windows, chill storage for cake, and seating cards.", owner: "Event Host", priority: "critical", dependencies: ["T3", "T4", "T5"], phase: "Readiness", dueOffsetDays: 1 },
    ],
    daySchedule: [
      { id: "S1", title: "Decor Styling & Sound Check", startMinutes: 16 * 60 + 30, durationMinutes: 60, location: "Main Lounge", owner: "Decor Lead", category: "Setup", description: "Arrange floral centerpieces, backdrop lighting, and test music levels." },
      { id: "S2", title: "Guest Arrival & Welcome Drinks", startMinutes: 17 * 60 + 30, durationMinutes: 45, location: "Garden Terrace", owner: "Event Host", category: "Hospitality", description: "Greet guests, serve signature drinks, and capture arrival photos." },
      { id: "S3", title: "Dinner Service & Mingling", startMinutes: 18 * 60 + 30, durationMinutes: 90, location: "Dining Area", owner: "Catering Liaison", category: "Catering", description: "Plated/buffet dinner service and acoustic background music." },
      { id: "S4", title: "Toasts & Cake Cutting Moment", startMinutes: 20 * 60 + 15, durationMinutes: 30, location: "Centerpiece Stage", owner: "Event Host", category: "Program", description: "Birthday toast, candle lighting, cake cutting, and dessert service." },
      { id: "S5", title: "Music, Dancing & Party Games", startMinutes: 20 * 60 + 45, durationMinutes: 90, location: "Main Lounge", owner: "Entertainment Lead", category: "Entertainment", description: "Curated dance set, photo booth moments, and interactive trivia." },
      { id: "S6", title: "Farewell Favors & Venue Wrap-Up", startMinutes: 22 * 60 + 15, durationMinutes: 30, location: "Exit Lobby", owner: "Event Host", category: "Wrap-Up", description: "Hand out guest favors, pack gifts, and settle final venue check." },
    ],
    resources: [
      { item: "Dinner & Beverage Covers", perGuestFactor: 1, baseQty: 2, category: "Food, Drinks & Cake", unitCostCents: 2200 },
      { item: "Party Favor Kits", perGuestFactor: 1, baseQty: 3, category: "Decor & Florals", unitCostCents: 500 },
    ],
    baseRisks: [
      { description: "Cake delivery delay or temperature damage prior to cutting ceremony.", severity: "high", probability: "low", mitigation: "Schedule cake delivery 90 minutes before guest arrival with reserved cold storage.", owner: "Catering Liaison" },
      { description: "Unplanned plus-ones exceeding seated dining capacity.", severity: "medium", probability: "medium", mitigation: "Confirm RSVP cutoff 5 days prior and reserve 10% overflow seating.", owner: "Event Host" },
    ],
  },
  conference: {
    label: "Conference",
    defaultVenueStyle: "Convention hall with keynote theater, sponsor foyer, and breakout rooms",
    budgetWeights: [
      { category: "Venue, AV & Livestream", percentage: 34, rationale: "Convention hall, multi-room AV technicians, and stage screens." },
      { category: "Catering & Networking Breaks", percentage: 26, rationale: "All-day coffee bar, plated/buffet lunch, and evening mixer." },
      { category: "Speaker Travel & Hospitality", percentage: 16, rationale: "Keynote honorariums, speaker green room, and travel stipends." },
      { category: "Registration, Badges & Ops", percentage: 14, rationale: "Badge printing kiosks, signage, directional staff, and security." },
      { category: "Contingency Reserve", percentage: 10, rationale: "AV backup hardware, overflow catering, and medical standby." },
    ],
    tasks: [
      { id: "T1", title: "Sign Convention Venue & AV Contract", description: "Lock keynote hall, breakout rooms, and dedicated AV engineering crew.", owner: "Conference Director", priority: "critical", dependencies: [], phase: "Foundation", dueOffsetDays: 45 },
      { id: "T2", title: "Confirm Keynote & Track Speakers", description: "Lock speaker roster, collect bios/headshots, and sign presentation agreements.", owner: "Program Chair", priority: "critical", dependencies: ["T1"], phase: "Programming", dueOffsetDays: 30 },
      { id: "T3", title: "Finalize Catering & Dietary Logistics", description: "Schedule morning coffee, boxed/buffet lunch flow, and allergen labeling.", owner: "Hospitality Manager", priority: "high", dependencies: ["T1"], phase: "Logistics", dueOffsetDays: 14 },
      { id: "T4", title: "Configure Badge Check-In & Signage", description: "Prepare QR badge kiosks, directional totems, and stage run-of-show cues.", owner: "Operations Lead", priority: "high", dependencies: ["T2"], phase: "Operations", dueOffsetDays: 10 },
      { id: "T5", title: "Collect & Test All Speaker Decks", description: "Gather slides in 16:9 format, check embedded media, and assign backup clickers.", owner: "AV Producer", priority: "critical", dependencies: ["T2"], phase: "Production", dueOffsetDays: 3 },
      { id: "T6", title: "Full Venue Dress Rehearsal & Cue Sync", description: "Walk stage transitions, test confidence monitors, and brief room captains.", owner: "Conference Director", priority: "critical", dependencies: ["T3", "T4", "T5"], phase: "Readiness", dueOffsetDays: 1 },
    ],
    daySchedule: [
      { id: "S1", title: "AV Load-In & Speaker Green Room Prep", startMinutes: 7 * 60 + 30, durationMinutes: 60, location: "Keynote Hall", owner: "AV Producer", category: "Production", description: "Mic checks, slide deck verification, and check-in desk boot-up." },
      { id: "S2", title: "Badge Pickup & Networking Breakfast", startMinutes: 8 * 60 + 30, durationMinutes: 60, location: "Grand Foyer", owner: "Operations Lead", category: "Registration", description: "Attendee registration, badge printing, and morning coffee." },
      { id: "S3", title: "Opening Keynote & Industry Panel", startMinutes: 9 * 60 + 30, durationMinutes: 90, location: "Keynote Hall", owner: "Program Chair", category: "Keynote", description: "Opening remarks, keynote presentation, and moderated panel." },
      { id: "S4", title: "Morning Breakout Tracks", startMinutes: 11 * 60 + 15, durationMinutes: 90, location: "Breakout Rooms A & B", owner: "Program Chair", category: "Sessions", description: "Focused technical and leadership sessions with Q&A." },
      { id: "S5", title: "Executive Lunch & Sponsor Expo", startMinutes: 12 * 60 + 45, durationMinutes: 75, location: "Expo Foyer", owner: "Hospitality Manager", category: "Catering", description: "Lunch service and structured networking booths." },
      { id: "S6", title: "Afternoon Sessions & Closing Fireside", startMinutes: 14 * 60 + 15, durationMinutes: 135, location: "Keynote Hall", owner: "Conference Director", category: "Program", description: "Afternoon case studies, closing fireside chat, and wrap-up." },
    ],
    resources: [
      { item: "Printed Badges & Lanyards", perGuestFactor: 1.05, baseQty: 15, category: "Registration, Badges & Ops", unitCostCents: 250 },
      { item: "Full-Day Catering Packages", perGuestFactor: 1, baseQty: 10, category: "Catering & Networking Breaks", unitCostCents: 3200 },
    ],
    baseRisks: [
      { description: "Last-minute keynote speaker travel delay or slide compatibility failure.", severity: "critical", probability: "medium", mitigation: "Require pre-loaded backup decks 72h prior and prepare a local moderator panel.", owner: "Program Chair" },
      { description: "Lunch buffet queue congestion delaying afternoon track start.", severity: "medium", probability: "high", mitigation: "Set up dual-sided buffet stations at 1 line per 80 attendees.", owner: "Hospitality Manager" },
    ],
  },
  wedding: {
    label: "Wedding",
    defaultVenueStyle: "Ceremony garden pavilion paired with reception banquet hall",
    budgetWeights: [
      { category: "Venue & Ceremony Setup", percentage: 28, rationale: "Ceremony lawn, reception hall, chairs, linens, and bridal suite." },
      { category: "Catering & Beverage Service", percentage: 32, rationale: "Cocktail hour hors d'oeuvres, plated/buffet dinner, and cake service." },
      { category: "Florals, Decor & Lighting", percentage: 16, rationale: "Ceremony arch, bouquets, table settings, and warm ambient uplighting." },
      { category: "Photography & Music", percentage: 14, rationale: "Lead photographer, ceremony audio, and reception DJ/band." },
      { category: "Contingency Reserve", percentage: 10, rationale: "Weather tenting, vendor overtime buffer, and emergency attire kit." },
    ],
    tasks: [
      { id: "T1", title: "Secure Ceremony & Reception Venue", description: "Sign venue contract, confirm rain backup hall, and lock vendor load-in hours.", owner: "Lead Coordinator", priority: "critical", dependencies: [], phase: "Foundation", dueOffsetDays: 60 },
      { id: "T2", title: "Book Catering, Photography & Music", description: "Finalize key creative vendors, tasting menu, and ceremony sound system.", owner: "Vendor Manager", priority: "critical", dependencies: ["T1"], phase: "Vendor Lock", dueOffsetDays: 40 },
      { id: "T3", title: "Send Invitations & Collect Meal Choices", description: "Track guest RSVPs, dietary allergies, and finalize table seating chart.", owner: "Guest Concierge", priority: "high", dependencies: ["T1"], phase: "Guest Experience", dueOffsetDays: 25 },
      { id: "T4", title: "Approve Floral Design & Lighting Plan", description: "Lock ceremony arch florals, table centerpieces, and warm uplighting cues.", owner: "Decor Director", priority: "high", dependencies: ["T2"], phase: "Design", dueOffsetDays: 18 },
      { id: "T5", title: "Distribute Master Timeline to Vendors", description: "Share load-in schedule, cue sheet, and emergency contact tree with all teams.", owner: "Lead Coordinator", priority: "critical", dependencies: ["T2", "T3", "T4"], phase: "Coordination", dueOffsetDays: 7 },
      { id: "T6", title: "Ceremony Rehearsal & Final Walkthrough", description: "Run processional cue timing, test lapel mics, and stage place cards.", owner: "Lead Coordinator", priority: "critical", dependencies: ["T5"], phase: "Readiness", dueOffsetDays: 1 },
    ],
    daySchedule: [
      { id: "S1", title: "Floral Installation & Sound Calibration", startMinutes: 13 * 60, durationMinutes: 120, location: "Ceremony Pavilion", owner: "Decor Director", category: "Setup", description: "Dress ceremony arch, place table florals, and test officiant/music audio." },
      { id: "S2", title: "Guest Seating & Prelude Music", startMinutes: 15 * 60 + 15, durationMinutes: 30, location: "Ceremony Pavilion", owner: "Guest Concierge", category: "Arrival", description: "Usher guests to ceremony seating with acoustic prelude." },
      { id: "S3", title: "Wedding Ceremony & Vows", startMinutes: 15 * 60 + 45, durationMinutes: 45, location: "Ceremony Pavilion", owner: "Lead Coordinator", category: "Ceremony", description: "Processional, vows, ring exchange, and recessional." },
      { id: "S4", title: "Cocktail Hour & Couple Portraits", startMinutes: 16 * 60 + 30, durationMinutes: 75, location: "Courtyard Terrace", owner: "Vendor Manager", category: "Hospitality", description: "Passed hors d'oeuvres and beverages while formal portraits wrap." },
      { id: "S5", title: "Reception Dinner, Toasts & First Dance", startMinutes: 18 * 60, durationMinutes: 120, location: "Banquet Hall", owner: "Lead Coordinator", category: "Reception", description: "Grand entrance, plated dinner service, speeches, and cake cutting." },
      { id: "S6", title: "Evening Dancing & Grand Send-Off", startMinutes: 20 * 60 + 15, durationMinutes: 105, location: "Banquet Hall", owner: "Vendor Manager", category: "Entertainment", description: "Open dance floor, late-night bites, and coordinated farewell." },
    ],
    resources: [
      { item: "Banquet Dinner & Beverage Settings", perGuestFactor: 1, baseQty: 4, category: "Catering & Beverage Service", unitCostCents: 4500 },
      { item: "Printed Menus & Place Cards", perGuestFactor: 1.05, baseQty: 10, category: "Florals, Decor & Lighting", unitCostCents: 250 },
    ],
    baseRisks: [
      { description: "Inclement weather impacting outdoor ceremony lawn.", severity: "critical", probability: "medium", mitigation: "Hold indoor Banquet Hall pivot ready with 3-hour pre-ceremony decision cutoff.", owner: "Lead Coordinator" },
      { description: "Photo session overrun delaying reception dinner service.", severity: "medium", probability: "high", mitigation: "Pre-build shot list with photographer and schedule 75-minute cocktail buffer.", owner: "Vendor Manager" },
    ],
  },
  custom: {
    label: "Custom Curated Event",
    defaultVenueStyle: "Adaptable multi-purpose venue tailored to event format",
    budgetWeights: [
      { category: "Venue & Technical Setup", percentage: 30, rationale: "Space booking, seating layout, sound, and projection gear." },
      { category: "Catering & Guest Hospitality", percentage: 30, rationale: "Refreshments, meal service, and dietary accommodations." },
      { category: "Program & Experience", percentage: 20, rationale: "Speakers, activities, host facilitation, and guest materials." },
      { category: "Operations & Signage", percentage: 10, rationale: "Check-in desk, wayfinding signage, and on-site staff." },
      { category: "Contingency Reserve", percentage: 10, rationale: "Buffer for unexpected equipment or headcount adjustments." },
    ],
    tasks: [
      { id: "T1", title: "Confirm Venue & Core Requirements", description: "Lock venue space, verify capacity, and confirm accessibility and power.", owner: "Event Producer", priority: "critical", dependencies: [], phase: "Foundation", dueOffsetDays: 21 },
      { id: "T2", title: "Lock Catering & Guest Amenities", description: "Select food and beverage package with clear dietary accommodations.", owner: "Hospitality Lead", priority: "high", dependencies: ["T1"], phase: "Hospitality", dueOffsetDays: 14 },
      { id: "T3", title: "Finalize Event Program & Run-of-Show", description: "Sequence speakers, activities, breaks, and transition cues.", owner: "Program Lead", priority: "high", dependencies: ["T1"], phase: "Programming", dueOffsetDays: 10 },
      { id: "T4", title: "Confirm Check-In & Signage Logistics", description: "Prepare guest list, badges/passes, and clear arrival instructions.", owner: "Operations Lead", priority: "medium", dependencies: ["T3"], phase: "Operations", dueOffsetDays: 5 },
      { id: "T5", title: "Pre-Event Vendor & Tech Walkthrough", description: "Confirm vendor arrival slots, test AV setup, and brief on-site crew.", owner: "Event Producer", priority: "critical", dependencies: ["T2", "T3", "T4"], phase: "Readiness", dueOffsetDays: 1 },
    ],
    daySchedule: [
      { id: "S1", title: "Venue Load-In & AV Check", startMinutes: 9 * 60, durationMinutes: 60, location: "Main Space", owner: "Event Producer", category: "Setup", description: "Stage layout verification, lighting check, and audio test." },
      { id: "S2", title: "Guest Arrival & Check-In", startMinutes: 10 * 60, durationMinutes: 45, location: "Welcome Lobby", owner: "Operations Lead", category: "Registration", description: "Attendee check-in, name badges, and welcome refreshments." },
      { id: "S3", title: "Core Program Session", startMinutes: 10 * 60 + 45, durationMinutes: 90, location: "Main Space", owner: "Program Lead", category: "Program", description: "Featured presentation, facilitated activity, and group engagement." },
      { id: "S4", title: "Meal & Networking Break", startMinutes: 12 * 60 + 30, durationMinutes: 60, location: "Dining Lounge", owner: "Hospitality Lead", category: "Catering", description: "Curated meal service and structured networking." },
      { id: "S5", title: "Afternoon Showcase & Closing", startMinutes: 13 * 60 + 45, durationMinutes: 75, location: "Main Space", owner: "Event Producer", category: "Closing", description: "Interactive wrap-up session, feedback collection, and farewell." },
    ],
    resources: [
      { item: "Guest Welcome & Signage Packs", perGuestFactor: 1.05, baseQty: 5, category: "Operations & Signage", unitCostCents: 300 },
      { item: "Catering & Refreshment Covers", perGuestFactor: 1, baseQty: 3, category: "Catering & Guest Hospitality", unitCostCents: 2000 },
    ],
    baseRisks: [
      { description: "Vendor coordination delay impacting session start time.", severity: "high", probability: "medium", mitigation: "Require vendor load-in 60 minutes prior to guest arrival with backup contact list.", owner: "Event Producer" },
      { description: "Budget drift across unallocated miscellaneous items.", severity: "medium", probability: "medium", mitigation: "Protect 10% contingency reserve until 48h prior to event.", owner: "Operations Lead" },
    ],
  },
};
