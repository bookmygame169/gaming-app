'use client';

import Link from 'next/link';
import './ownerNav.css';
import { LucideIcon, Globe, X, ArrowUpRight } from 'lucide-react';
import { ownerPathForTab } from '../navigation';
import {
    LayoutDashboard,
    CreditCard,
    CalendarCheck,
    Users,
    Gamepad2,
    Ticket,
    BarChart3,
    Settings,
    LogOut,
    Menu,
    Package,
    Trophy,
    Sparkles,
    Star,
    IndianRupee,
    Wallet,
    PanelLeftClose,
    PanelLeftOpen,
    ScanLine,
    Percent,
} from 'lucide-react';

const GROUPS = [
    { title: 'Daily operations', items: [
        { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
        { id: 'stations', label: 'Stations', icon: Gamepad2 },
        { id: 'bookings', label: 'Bookings', icon: CalendarCheck },
        { id: 'billing', label: 'Billing', icon: CreditCard },
    ] },
    { title: 'Players', items: [
        { id: 'customers', label: 'Customers', icon: Users },
        { id: 'memberships', label: 'Memberships', icon: Ticket },
        { id: 'wallet', label: 'Wallet', icon: Wallet },
        { id: 'loyalty', label: 'Loyalty', icon: Sparkles },
    ] },
    { title: 'Business', items: [
        { id: 'payments', label: 'Payments', icon: IndianRupee },
        { id: 'reports', label: 'Reports', icon: BarChart3 },
        { id: 'inventory', label: 'Inventory', icon: Package },
    ] },
    { title: 'Promotions', items: [
        { id: 'coupons', label: 'Coupons', icon: Percent },
        { id: 'tournaments', label: 'Tournaments', icon: Trophy },
        { id: 'reviews', label: 'Reviews', icon: Star },
    ] },
    { title: 'Setup', items: [
        { id: 'cafe-details', label: 'Your website', icon: Globe },
        { id: 'settings', label: 'Settings', icon: Settings },
    ] },
] as const;

/** The group a tab sits in, for the top bar's "RIGHT NOW ›" line. */
export function navGroupFor(tab: string): string | null {
    return GROUPS.find((group) => group.items.some((item) => item.id === tab))?.title ?? null;
}

type NavTabId = (typeof GROUPS)[number]['items'][number]['id'];

interface SidebarProps {
    activeTab: string;
    onTabChange: (tab: NavTabId) => void;
    cafeName: string;
    isMobile: boolean;
    isOpen: boolean;
    onClose: () => void;
    onLogout: () => void;
    collapsed: boolean;
    onToggleCollapsed: () => void;
    /**
     * Counts of work waiting inside a tab, keyed by tab id. Shown as a badge so
     * a payment to check or a review to answer is visible from wherever the
     * owner happens to be, instead of only after clicking in.
     */
    badges?: Partial<Record<string, number>>;
}

function NavItem({
    item,
    isActive,
    collapsed,
    badge = 0,
    href,
    onNavigate,
}: {
    item: { id: string; label: string; icon: LucideIcon };
    isActive: boolean;
    collapsed: boolean;
    badge?: number;
    href: string;
    onNavigate?: () => void;
}) {
    const Icon = item.icon;

    return (
        <Link
            href={href}
            onClick={onNavigate}
            aria-current={isActive ? 'page' : undefined}
            aria-label={item.label + (badge ? ' (' + badge + ')' : '')}
            title={collapsed ? item.label : undefined}
            className={`relative my-px flex items-center gap-3.5 transition-colors ${
                collapsed ? 'justify-center px-0 py-2' : 'px-3 py-[7px]'
            } ${
                isActive
                    ? 'bg-[#d8ff3c]/[0.10] text-[#f2f0ea]'
                    : 'text-[#f2f0ea]/55 hover:bg-[#f2f0ea]/[0.05] hover:text-[#f2f0ea]'
            }`}
        >
            {isActive && (
                <span className="absolute left-0 bottom-2 top-2 w-[3px] rounded-full bg-[#d8ff3c]" />
            )}

            <Icon
                size={19}
                strokeWidth={1.7}
                className={`shrink-0 ${isActive ? 'text-[#d8ff3c]' : ''}`}
            />

            {!collapsed && (
                <span className="truncate text-[14px] font-semibold tracking-[-0.01em]">
                    {item.label}
                </span>
            )}

            {badge > 0 &&
                // Collapsed shows a dot rather than a number: there is no room
                // for a count, but "something is waiting" still fits.
                (collapsed ? (
                    <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#ff5c2b]" />
                ) : (
                    <span className="ml-auto rounded-md bg-orange-500/10 px-2 py-0.5 shrink-0 font-mono text-[10px] tracking-[0.06em] text-[#ff5c2b]">
                        {badge > 99 ? '99+' : badge}
                    </span>
                ))}
        </Link>
    );
}

export function Sidebar({
    activeTab,
    onTabChange,
    cafeName,
    isMobile,
    isOpen,
    onClose,
    onLogout,
    collapsed,
    onToggleCollapsed,
    badges = {},
}: SidebarProps) {
    const handleNav = (id: NavTabId) => {
        onTabChange(id);
        if (isMobile) onClose();
    };

    const isCollapsed = collapsed && !isMobile;
    const sidebarWidth = isMobile ? 'w-[86vw] max-w-[320px]' : isCollapsed ? 'w-[76px]' : 'w-[248px]';

    const initials = cafeName
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word[0])
        .join('')
        .toUpperCase() || 'BG';

    return (
        <>
            {isMobile && isOpen && (
                <div className="fixed inset-0 z-40 bg-black/70 backdrop-blur-sm" onClick={onClose} />
            )}

            <aside
                inert={isMobile && !isOpen}
                data-mini={isCollapsed}
                className={`bmg-rail fixed left-0 top-0 z-50 flex h-screen flex-col overflow-hidden border-r border-[#f2f0ea]/10 bg-[#0e0e10] transition-all duration-200 ${sidebarWidth} ${
                    isMobile ? (isOpen ? 'translate-x-0' : '-translate-x-full') : 'translate-x-0'
                }`}
            >
                <div className="bmg-identity">
                    <Link href="/owner" aria-label="BookMyGame dashboard" onClick={() => handleNav('dashboard')}>
                        <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true">
                            <rect width="36" height="36" rx="11" fill="#d8ff3c" />
                            <path transform="translate(4 4)" fill="#101115" fillRule="evenodd" d="M6 3h14a6 6 0 0 1 3 11 5.7 5.7 0 0 1-4 11H2l1.6-9H8l.7-4H4.4L6 3Zm6 5-2 12 10-6Z"/>
                        </svg>
                        {!isCollapsed && <span>BOOKMY<i>GAME</i><small>Owner console</small></span>}
                    </Link>
                    {isMobile && <button aria-label="Close navigation" onClick={onClose}><X size={19}/></button>}
                    {!isMobile && (
                        <button
                            type="button"
                            onClick={onToggleCollapsed}
                            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
                            className="flex h-7 w-7 shrink-0 items-center justify-center text-[#f2f0ea]/[0.42] transition-colors hover:bg-[#f2f0ea]/[0.07] hover:text-[#f2f0ea]"
                        >
                            {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
                        </button>
                    )}
                </div>

                <nav aria-label="Owner navigation" className="flex min-h-0 flex-1 flex-col overflow-y-auto px-3 pb-2 pt-1">
                    {GROUPS.map((group, index) => (
                        <div key={group.title} className={index > 0 ? 'mt-3' : ''}>
                            {isCollapsed ? (
                                index > 0 && <span className="mx-3 mb-2 block h-px bg-[#f2f0ea]/10" />
                            ) : (
                                <span className="block uppercase px-3 pb-1.5 pt-1 text-[10px] font-bold tracking-[0.14em] text-[#979ba7]">
                                    {group.title}
                                </span>
                            )}
                            {group.items.map((item) => (
                                <div key={item.id}>
                                    <NavItem
                                        item={item}
                                        isActive={activeTab === item.id}
                                        collapsed={isCollapsed}
                                        badge={badges[item.id] ?? 0}
                                        href={ownerPathForTab(item.id)}
                                        onNavigate={() => handleNav(item.id)}
                                    />
                                </div>
                            ))}
                        </div>
                    ))}
                </nav>

                <div className="bmg-rail-foot flex shrink-0 flex-col gap-2 px-3 py-3">
                    <button
                        type="button"
                        onClick={onLogout}
                        title={isCollapsed ? 'Logout' : undefined}
                        className={`flex items-center gap-3.5 px-3 py-2.5 text-[#ff5c2b] transition-colors hover:bg-[#ff5c2b]/[0.09] ${
                            isCollapsed ? 'justify-center px-0' : ''
                        }`}
                    >
                        <LogOut size={21} strokeWidth={1.7} className="shrink-0" />
                        {!isCollapsed && (
                            <span className="whitespace-nowrap text-[15px] font-semibold tracking-[-0.01em]">
                                Logout
                            </span>
                        )}
                    </button>

                    {/* The scanner reads the code on a locked PC, which is the
                        one thing here that gets used standing up, away from the
                        desk. It is a real page, not the design's placeholder. */}
                    <Link
                        href="/scan"
                        title={isCollapsed ? 'Scan QR ticket' : undefined}
                        className={`flex items-center gap-3 border border-[#f2f0ea]/10 bg-[#17171a] px-3.5 py-3 transition-colors hover:border-[#d8ff3c] hover:bg-[#d8ff3c]/[0.08] ${
                            isCollapsed ? 'justify-center px-0' : ''
                        }`}
                    >
                        <ScanLine size={19} strokeWidth={1.7} className="shrink-0 text-[#d8ff3c]" />
                        {!isCollapsed && (
                            <span className="whitespace-nowrap text-sm font-bold tracking-[-0.01em] text-[#f2f0ea]">
                                Scan QR Ticket
                            </span>
                        )}
                    </Link>

                    <Link
                        href="/"
                        title={isCollapsed ? cafeName : undefined}
                        className={`flex items-center gap-3 bg-[#141417] px-3 py-2.5 transition-colors hover:bg-[#1c1c20] ${
                            isCollapsed ? 'justify-center px-0' : ''
                        }`}
                    >
                        <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-full bg-[#d8ff3c] text-[12.5px] font-black text-[#0b0b0c]">
                            {initials}
                        </span>
                        {!isCollapsed && (
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <span className="truncate text-[13.5px] font-bold tracking-[-0.01em] text-[#f2f0ea]">
                                    {cafeName}
                                </span>
                                <span className="truncate text-[11.5px] text-[#f2f0ea]/40">
                                    Customer site
                                </span>
                            </div>
                        )}
                        {!isCollapsed && <ArrowUpRight size={16} className="ml-auto shrink-0 text-white/60" />}
                    </Link>
                </div>
            </aside>
        </>
    );
}

export function MobileMenuButton({ onClick }: { onClick: () => void }) {
    return (
        <button
            onClick={onClick}
            className="flex h-9 w-9 items-center justify-center border border-[#f2f0ea]/10 bg-[#f2f0ea]/5 text-[#f2f0ea] transition-colors hover:bg-[#f2f0ea]/10"
        >
            <Menu size={18} />
        </button>
    );
}
