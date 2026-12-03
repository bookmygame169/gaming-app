import { ConsoleId } from "@/lib/constants";

export type OwnerStats = {
  cafesCount: number;
  bookingsToday: number;
  recentBookings: number;
  todayRevenue: number;
  weekRevenue: number;
  monthRevenue: number | null;   // null when loaded data window doesn't cover full month
  quarterRevenue: number | null; // null when loaded data window doesn't cover full quarter
  totalRevenue: number;
  totalBookings: number;
  pendingBookings: number;
};

export type CafeRow = {
  id: string;
  name: string | null;
  slug?: string | null;
  city?: string | null;
  address?: string | null;
  description?: string | null;
  email?: string | null;
  phone?: string | null;
  website?: string | null;
  opening_hours?: string | null;
  status?: string | null;
  // Where this cafe's own UPI payments land. Absent means online payment is
  // off for them, not that a platform account collects it instead.
  upi_id?: string | null;
  upi_display_name?: string | null;
  hourly_price?: number | null;
  price_starts_from?: number | null;
  google_maps_url?: string | null;
  instagram_url?: string | null;
  cover_url?: string | null;
  monitor_details?: string | null;
  processor_details?: string | null;
  gpu_details?: string | null;
  ram_details?: string | null;
  accessories_details?: string | null;
  peak_hours?: string | null;
  popular_games?: string | null;
  offers?: string | null;
  ps5_count?: number | null;
  ps4_count?: number | null;
  xbox_count?: number | null;
  pc_count?: number | null;
  pool_count?: number | null;
  snooker_count?: number | null;
  arcade_count?: number | null;
  vr_count?: number | null;
  steering_wheel_count?: number | null;
  racing_sim_count?: number | null;
  created_at?: string | null;
  updated_at?: string | null;
  user_id?: string | null;
  is_active?: boolean | null;
};

export type BookingRow = {
  id: string;
  cafe_id: string | null;
  user_id: string | null;
  booking_date: string | null;
  start_time: string | null;
  duration?: number | null;
  total_amount: number | null;
  status: string | null;
  source: string | null;
  payment_mode?: string | null;
  /** When the money was taken; null = pay at the end. */
  paid_at?: string | null;
  /** How much was taken then. */
  paid_amount?: number | null;
  created_at: string | null;
  updated_at?: string | null;
  deleted_at?: string | null;
  customer_name?: string | null; // For walk-in bookings only
  customer_phone?: string | null; // For walk-in bookings only
  booking_items?: Array<{
    id: string;
    console: string | null;
    quantity: number | null;
    price: number | null;
    title?: string | null;
    /** A game priced above its console, e.g. "GTA 6". Null for a normal session. */
    game_title?: string | null;
  }>;
  booking_orders?: Array<{
    id: string;
    quantity?: number | null;
    total_price: number | null;
  }>;
  user_name?: string | null;
  user_email?: string | null;
  user_phone?: string | null;
  cafe_name?: string | null;
};

export type NavTab = 'dashboard' | 'sessions' | 'customers' | 'stations' | 'tournaments' | 'memberships' | 'loyalty' | 'reviews' | 'payments' | 'wallet' | 'coupons' | 'reports' | 'settings' | 'overview' | 'live-status' | 'bookings' | 'cafe-details' | 'analytics' | 'billing' | 'inventory';

export type PricingTier = {
  qty1_30min: number | null;
  qty1_60min: number | null;
  qty2_30min: number | null;
  qty2_60min: number | null;
  qty3_30min: number | null;
  qty3_60min: number | null;
  qty4_30min: number | null;
  qty4_60min: number | null;
};

export type BillingItem = {
    id: string;
    console: ConsoleId;
    quantity: number;
    duration: number;
    price: number;
};
