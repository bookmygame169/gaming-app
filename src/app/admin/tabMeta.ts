import type { NavTab } from "./types";

/** The heading each admin tab shows at the top of the page. */
export const TAB_META: Record<NavTab, { title: string; subtitle: string; eyebrow: string }> = {
  overview: {
    title: "Mission Control",
    subtitle: "Watch platform growth, revenue pulse, and operator health from one control surface.",
    eyebrow: "Live Platform Feed",
  },
  cafes: {
    title: "Café Network",
    subtitle: "Review store performance, spotlight top operators, and intervene on weak locations.",
    eyebrow: "Operations",
  },
  users: {
    title: "Account Roster",
    subtitle: "Track customers, owners, and admin role changes across the network.",
    eyebrow: "Identity",
  },
  'offline-customers': {
    title: "Offline Customers",
    subtitle: "Walk-in customers entered manually by owners — grouped by phone number.",
    eyebrow: "Walk-ins",
  },
  bookings: {
    title: "Booking Traffic",
    subtitle: "Inspect live booking flow, anomalies, and booking quality across all cafés.",
    eyebrow: "Reservations",
  },
  revenue: {
    title: "Revenue Desk",
    subtitle: "Monitor gross earnings and identify the sharpest changes in platform monetization.",
    eyebrow: "Finance",
  },
  reports: {
    title: "Insight Lab",
    subtitle: "Deep-dive into trends, compare windows, and turn raw data into operator decisions.",
    eyebrow: "Analytics",
  },
  settings: {
    title: "Control Settings",
    subtitle: "Update admin credentials and platform controls without leaving the command deck.",
    eyebrow: "Security",
  },
  announcements: {
    title: "Broadcast Studio",
    subtitle: "Push platform-wide messaging with sharper targeting and cleaner oversight.",
    eyebrow: "Comms",
  },
  'audit-logs': {
    title: "Audit Trail",
    subtitle: "See who changed what, when they changed it, and what needs review.",
    eyebrow: "Governance",
  },
  coupons: {
    title: "Offer Engine",
    subtitle: "Track discount programs, café-level promotions, and redemption pressure points.",
    eyebrow: "Growth",
  },
  'owner-access': {
    title: "Owner Access",
    subtitle: "Manage which Google accounts can sign in to the owner dashboard.",
    eyebrow: "Access Control",
  },
  subscriptions: {
    title: "Subscriptions",
    subtitle: "Track active memberships, hours remaining, and subscription revenue across all cafés.",
    eyebrow: "Members",
  },
};
