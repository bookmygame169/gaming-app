'use client';

import { passStatus } from '@/lib/ownerAvailability';
import { useState, useMemo, useEffect } from 'react';
import { Card, Button, Input, Select } from './ui';
import './memberships.css';
import { WhatToFix, type Insight } from './consoleUi';
import { BadgeCheck, Clock3, Download, Infinity as Unlimited, CalendarClock, Search, Play, Square,
    Pencil, Timer, Trash2, Plus, Ticket, Users, MessageCircle, Gamepad2, Monitor } from 'lucide-react';
import { XCircle, CheckCircle2, AlertTriangle } from 'lucide-react';
import { buildWhatsAppUrl } from '../utils';
import { useOwnerClock } from '../context/OwnerDashboardContext';
import { ownerApi } from '../ownerApi';

type MembershipPlanType = 'day_pass' | 'hourly_package';
const money = (value: number) => '₹' + value.toLocaleString('en-IN');

function remainingHours(sub: Subscription, elapsedSeconds: number) {
    return Math.max(0, Math.round(((sub.hours_remaining || 0) - elapsedSeconds / 3600) * 10000) / 10000);
}

function durationLabel(hours: number) {
    const minutes = Math.ceil(Math.round(hours * 3600) / 60);
    if (minutes < 60) return minutes + 'm';
    return Math.floor(minutes / 60) + 'h' + (minutes % 60 ? ' ' + (minutes % 60) + 'm' : '');
}

const DAY_PASS_END_LABEL = '10:00 PM';

interface MembershipPlan {
    id: string;
    cafe_id: string;
    name: string;
    description?: string | null;
    price: number;
    hours: number | null;
    is_unlimited?: boolean | null;
    validity_days: number;
    plan_type: MembershipPlanType | 'hourly_bundle';
    console_type: string;
    player_count: 'single' | 'double';
}

interface Subscription {
    id: string;
    cafe_id: string;
    user_id: string;
    membership_plan_id: string;
    hours_purchased: number;
    hours_remaining: number;
    amount_paid: number;
    purchase_date: string;
    expiry_date: string;
    status: 'active' | 'expired' | 'cancelled';
    payment_mode: string;
    customer_name: string;
    customer_phone: string;
    is_unlimited?: boolean | null;
    membership_plans: MembershipPlan | null;
}

interface MembershipsProps {
    isMobile: boolean;
    cafeId: string;
    cafeOpeningHours?: string;
    subscriptions: Subscription[];
    membershipPlans: MembershipPlan[];
    activeTimers: Map<string, number>;
    /** Omitted by callers that let this component keep its own clock. */
    timerElapsed?: Map<string, number>;
    onStartTimer: (subscriptionId: string) => Promise<void>;
    onStopTimer: (subscriptionId: string) => Promise<void>;
    onRefresh: () => void;
}

function normalizePlanType(planType?: string | null): MembershipPlanType {
    return planType === 'day_pass' ? 'day_pass' : 'hourly_package';
}

function isHourlyPlan(planType?: string | null): boolean {
    return normalizePlanType(planType) === 'hourly_package';
}

function isDayPassSubscription(subscription: Subscription): boolean {
    return normalizePlanType(subscription.membership_plans?.plan_type) === 'day_pass';
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'Unknown error';
}

export function Memberships({
    cafeId,
    subscriptions,
    membershipPlans,
    activeTimers,
    timerElapsed: timerElapsedProp,
    onStartTimer,
    onStopTimer,
    onRefresh
}: MembershipsProps) {
    // Subscribed here rather than passed down, so the once-a-second tick
    // re-renders this list alone instead of every tab above it.
    const clock = useOwnerClock();
    // From the ticking clock rather than Date.now(), so "days left" stays
    // current and drawing the list has no hidden dependency on the time.
    const nowMs = clock.currentTime.getTime();
    const timerElapsed = timerElapsedProp ?? clock.timerElapsed;
    const [subTab, setSubTab] = useState<'subscriptions' | 'plans'>('subscriptions');

    // Subscription Filter States
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [planFilter, setPlanFilter] = useState('all');

    // Plan Management States
    const [showPlanModal, setShowPlanModal] = useState(false);
    const [editingPlan, setEditingPlan] = useState<MembershipPlan | null>(null);
    const [savingPlan, setSavingPlan] = useState(false);

    // Adjust Hours State
    const [editWho, setEditWho] = useState<{ id: string; name: string; phone: string } | null>(null);
    const [editName, setEditName] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [editSaving, setEditSaving] = useState(false);

    /**
     * Corrects the name and number a membership is held against.
     *
     * The number matters more than it looks. A member scanning the lock screen
     * is found by their phone number and nothing else, so one wrong digit means
     * the plan they paid for cannot be found at the machine - and until now the
     * only way to fix that was to delete the membership and sell it again.
     */
    const handleSaveWho = async () => {
        if (!editWho) return;

        const name = editName.trim();
        const phone = editPhone.replace(/\D/g, '');

        if (name.length < 2) { alert('Enter the customer\'s name.'); return; }
        if (phone.length !== 10) { alert('Enter the 10-digit mobile number their hours are held against.'); return; }

        setEditSaving(true);
        try {
            await ownerApi('/api/owner/subscriptions', {
                method: 'PATCH',
                body: { id: editWho.id, updates: { customer_name: name, customer_phone: phone } },
            });
            onRefresh();
            setEditWho(null);
        } catch (error: unknown) {
            alert('Could not save those details: ' + getErrorMessage(error));
        } finally {
            setEditSaving(false);
        }
    };

    const [adjustHoursSub, setAdjustHoursSub] = useState<{ id: string; name: string; current: number } | null>(null);
    const [adjustHoursDelta, setAdjustHoursDelta] = useState('');
    const [adjustHoursSaving, setAdjustHoursSaving] = useState(false);

    const handleAdjustHours = async () => {
        if (!adjustHoursSub) return;
        const delta = parseFloat(adjustHoursDelta);
        if (isNaN(delta) || delta === 0) { alert('Enter a non-zero value (e.g. +2 or -1.5)'); return; }
        const newHours = Math.max(0, adjustHoursSub.current + delta);
        setAdjustHoursSaving(true);
        try {
            await ownerApi('/api/owner/subscriptions', {
                method: 'PATCH',
                body: { id: adjustHoursSub.id, updates: { hours_remaining: newHours } },
            });
            onRefresh();
            setAdjustHoursSub(null);
            setAdjustHoursDelta('');
        } catch (error: unknown) {
            alert('Failed to adjust hours: ' + getErrorMessage(error));
        } finally {
            setAdjustHoursSaving(false);
        }
    };

    // Add Subscription States
    const [showAddSubModal, setShowAddSubModal] = useState(false);
    const [savingSub, setSavingSub] = useState(false);
    const [subCustomerName, setSubCustomerName] = useState('');
    const [subCustomerPhone, setSubCustomerPhone] = useState('');

    // Whether this number reaches a BookMyGame account.
    //
    // A membership is joined to its owner by phone number alone, so one typed
    // against a number nobody has registered goes nowhere - and nothing used to
    // say so. This is the only moment it can still be fixed: the customer is at
    // the counter and can be asked to install the app.
    // The answer is stored with the number it was for, and the state shown is
    // worked out from that: idle under ten digits, checking until this
    // number's answer arrives. Setting idle/checking inside the effect drew
    // an extra frame on every keystroke.
    const [accountCheck, setAccountCheck] = useState<{ phone: string; result: 'yes' | 'no' | 'idle' } | null>(null);
    const accountDigits = subCustomerPhone.replace(/\D/g, '');
    const accountState: 'idle' | 'checking' | 'yes' | 'no' =
        accountDigits.length < 10
            ? 'idle'
            : accountCheck?.phone === accountDigits
                ? accountCheck.result
                : 'checking';

    useEffect(() => {
        const digits = subCustomerPhone.replace(/\D/g, '');
        if (digits.length < 10) return;

        let cancelled = false;

        // Debounced: this fires on every keystroke once ten digits are in, and
        // the owner is often still typing a longer number.
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`/api/owner/account-check?phone=${encodeURIComponent(digits)}`, {
                    credentials: 'include',
                });
                const data = await res.json().catch(() => ({}));
                if (!cancelled) setAccountCheck({ phone: digits, result: data?.hasAccount ? 'yes' : 'no' });
            } catch {
                // Silent: this sits beside a sale and must never block one.
                if (!cancelled) setAccountCheck({ phone: digits, result: 'idle' });
            }
        }, 400);

        return () => { cancelled = true; clearTimeout(timer); };
    }, [subCustomerPhone]);
    const [subSelectedPlanId, setSubSelectedPlanId] = useState('');
    const [subAmountPaid, setSubAmountPaid] = useState('');
    const [subPaymentMode, setSubPaymentMode] = useState('cash');

    // Customer autocomplete
    const [allCustomers, setAllCustomers] = useState<{ name: string; phone: string }[]>([]);
    const [suggestions, setSuggestions] = useState<{ name: string; phone: string }[]>([]);
    const [showSuggestions, setShowSuggestions] = useState(false);

    // New Plan Form States
    const [newPlanName, setNewPlanName] = useState('');
    const [newPlanDescription, setNewPlanDescription] = useState('');
    const [newPlanPrice, setNewPlanPrice] = useState('');
    const [newPlanHours, setNewPlanHours] = useState('');
    const [newPlanValidity, setNewPlanValidity] = useState('30');
    const [newPlanType, setNewPlanType] = useState<MembershipPlanType>('hourly_package');
    const [newPlanUnlimited, setNewPlanUnlimited] = useState(false);
    const [newPlanConsoleType, setNewPlanConsoleType] = useState('PC');
    const [newPlanPlayerCount, setNewPlanPlayerCount] = useState('single');

    const cafeMembershipPlans = useMemo(() => {
        return membershipPlans.filter(plan => !cafeId || plan.cafe_id === cafeId);
    }, [membershipPlans, cafeId]);

    const hourlyMembershipPlans = useMemo(() => {
        return cafeMembershipPlans.filter(plan => isHourlyPlan(plan.plan_type));
    }, [cafeMembershipPlans]);

    // Day passes belong in plan sales, but are managed from Bookings.
    const planSales = useMemo(() => subscriptions.filter(sub => !cafeId || sub.cafe_id === cafeId), [subscriptions, cafeId]);
    const cafeSubscriptions = useMemo(() => planSales
        .filter(sub => !isDayPassSubscription(sub))
        .map(sub => ({ ...sub, status: passStatus(sub.status, sub.expiry_date, nowMs) })),
        [planSales, nowMs]);

    /** Everything every plan has taken, which the per-plan bar is a share of. */
    const planRevenueTotal = planSales.reduce(
        (sum, sub) => sum + (Number(sub.amount_paid) || 0), 0
    );


    const downloadCsv = (name: string, header: string[], rows: string[][]) => {
        const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
        const csv = [header, ...rows].map((cols) => cols.map(escape).join(',')).join('\n');
        const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const exportMembersCsv = () => downloadCsv('memberships', 
        ['Member', 'Phone', 'Plan', 'Paid', 'Hours bought', 'Hours left', 'Expires', 'Status'],
        filteredSubscriptions.map((sub) => [
            sub.customer_name || '',
            sub.customer_phone || '',
            sub.membership_plans?.name || '',
            String(sub.amount_paid ?? ''),
            sub.is_unlimited ? 'unlimited' : String(sub.hours_purchased ?? ''),
            sub.is_unlimited ? 'unlimited' : String(sub.hours_remaining ?? ''),
            sub.expiry_date || '',
            sub.status || '',
        ]));

    const exportPlansCsv = () => downloadCsv('membership-plans',
        ['Plan', 'Console', 'Price', 'Hours', 'Validity days', 'Sold', 'Revenue'],
        cafeMembershipPlans.map((plan) => {
            const on = planSales.filter((sub) => sub.membership_plan_id === plan.id);
            return [
                plan.name,
                plan.console_type || '',
                String(plan.price),
                plan.is_unlimited ? 'unlimited' : String(plan.hours ?? ''),
                String(plan.validity_days ?? ''),
                String(on.length),
                String(Math.round(on.reduce((sum, sub) => sum + (Number(sub.amount_paid) || 0), 0))),
            ];
        }));

    /** Passes inside their last week, worth a message before they lapse. */
    const expiringSoon = cafeSubscriptions
        .filter((sub) => {
            if (!sub.expiry_date || sub.status !== 'active') return false;
            const timeLeft = new Date(sub.expiry_date).getTime() - nowMs;
            return timeLeft >= 0 && timeLeft <= 7 * 86400000;
        })
        .sort((a, b) => new Date(a.expiry_date || 0).getTime() - new Date(b.expiry_date || 0).getTime());

    /** Which plans are earning, and which passes are about to go quiet. */
    const insights: Insight[] = (() => {
        const out: Insight[] = [];

        const sold = cafeMembershipPlans
            .map((plan) => ({
                plan,
                count: planSales.filter((sub) => sub.membership_plan_id === plan.id).length,
            }));
        const neverSold = sold.filter((p) => p.count === 0);

        // A price list nobody buys from.
        if (cafeMembershipPlans.length > 0 && neverSold.length > 0) {
            out.push({
                id: 'plans-never-sold',
                tone: neverSold.length === cafeMembershipPlans.length ? 'orange' : 'ink',
                title: `${neverSold.length} of ${cafeMembershipPlans.length} plans ${neverSold.length === 1 ? 'has' : 'have'} never sold`,
                detail: `${neverSold.slice(0, 3).map((p) => p.plan.name).join(', ')}${neverSold.length > 3 ? ` and ${neverSold.length - 3} more` : ''}.`,
            });
        }

        // Everything riding on a single plan.
        const top = sold.filter((p) => p.count > 0).sort((a, b) => b.count - a.count)[0];
        if (top && planSales.length > 0 && top.count === planSales.length && cafeMembershipPlans.length > 1) {
            out.push({
                id: 'single-plan',
                tone: 'ink',
                title: `Every pass sold is ${top.plan.name}`,
                detail: `₹${Math.round(planRevenueTotal).toLocaleString('en-IN')} of membership revenue from one plan. Worth knowing whether the others are wrong, or just never mentioned.`,
            });
        }

        // Passes running out.
        if (expiringSoon.length > 0) {
            const value = expiringSoon.reduce((sum, sub) => sum + (Number(sub.amount_paid) || 0), 0);
            out.push({
                id: 'expiring',
                tone: 'orange',
                title: `${expiringSoon.length} ${expiringSoon.length === 1 ? 'pass expires' : 'passes expire'} within the week, worth ₹${value.toLocaleString('en-IN')}`,
                detail: 'Filter by Expiring to review these passes. The WhatsApp shortcut opens a draft for you to review.',
            });
        }

        return out;
    })();

    const active = cafeSubscriptions.filter(sub => sub.status === 'active');
    const hoursLeft = (sub: Subscription) => remainingHours(sub, activeTimers.has(sub.id) ? timerElapsed.get(sub.id) || 0 : 0);
    const hoursOwed = active.reduce((sum, sub) => sum + (sub.is_unlimited ? 0 : hoursLeft(sub)), 0);
    const expiringIds = new Set(expiringSoon.map(sub => sub.id));
    const statuses = [
        { id: 'all', label: 'All passes', count: cafeSubscriptions.length },
        { id: 'active', label: 'Active', count: active.length },
        { id: 'expiring', label: 'Expiring', count: expiringSoon.length },
        { id: 'expired', label: 'Expired', count: cafeSubscriptions.filter(sub => sub.status === 'expired').length },
        { id: 'cancelled', label: 'Cancelled', count: cafeSubscriptions.filter(sub => sub.status === 'cancelled').length },
    ];
    const query = search.trim().toLowerCase();
    const filteredSubscriptions = (statusFilter === 'expiring' ? expiringSoon : cafeSubscriptions).filter(sub => {
        const matchesSearch = !query || sub.customer_name?.toLowerCase().includes(query) || sub.customer_phone?.includes(query);
        const matchesStatus = statusFilter === 'all' || statusFilter === 'expiring' || sub.status === statusFilter;
        return matchesSearch && matchesStatus && (planFilter === 'all' || sub.membership_plan_id === planFilter);
    });

    // Handlers
    const handleSavePlan = async () => {
        if (!newPlanName || !newPlanPrice || !newPlanValidity) {
            alert('Please fill in all required fields');
            return;
        }

        if (isHourlyPlan(newPlanType) && !newPlanUnlimited && !newPlanHours) {
            alert('Please enter hours for an hourly plan');
            return;
        }

        try {
            setSavingPlan(true);
            const planData = {
                name: newPlanName,
                description: newPlanDescription || null,
                price: parseFloat(newPlanPrice),
                hours: isHourlyPlan(newPlanType) && !newPlanUnlimited && newPlanHours ? parseFloat(newPlanHours) : null,
                is_unlimited: isHourlyPlan(newPlanType) && newPlanUnlimited,
                validity_days: newPlanType === 'day_pass' ? 1 : parseInt(newPlanValidity),
                plan_type: normalizePlanType(newPlanType),
                console_type: newPlanConsoleType,
                player_count: newPlanPlayerCount,
            };

            if (!cafeId) throw new Error('No cafe selected');

            const requestBody = editingPlan
                ? { id: editingPlan.id, ...planData }
                : { ...planData, cafe_id: cafeId };

            await ownerApi('/api/owner/membership-plans', {
                body: requestBody,
                fallbackMessage: 'Failed to save plan',
            });

            setShowPlanModal(false);
            setEditingPlan(null);
            onRefresh();
            resetForm();

        } catch (error: unknown) {
            alert('Error saving plan: ' + getErrorMessage(error));
        } finally {
            setSavingPlan(false);
        }
    };

    const handleDeletePlan = async (planId: string) => {
        if (!confirm('Are you sure? This will hide the plan from new purchases.')) return;

        const res = await fetch(`/api/owner/membership-plans?id=${planId}`, { method: 'DELETE' });
        const result = await res.json();
        if (!res.ok) {
            alert('Error deleting plan: ' + (result.error || 'Unknown error'));
        } else {
            onRefresh();
        }
    };

    const resetForm = () => {
        setNewPlanName('');
        setNewPlanDescription('');
        setNewPlanPrice('');
        setNewPlanHours('');
        setNewPlanValidity('30');
        setNewPlanType('hourly_package');
        setNewPlanUnlimited(false);
        setNewPlanConsoleType('PC');
        setNewPlanPlayerCount('single');
    };

    const handleAddSubscription = async () => {
        if (!subCustomerName.trim()) {
            alert('Customer name is required');
            return;
        }
        if (!subCustomerPhone.trim()) {
            alert('Phone number is required');
            return;
        }
        if (!/^\+?\d[\d\s\-()]{7,14}$/.test(subCustomerPhone.trim())) {
            alert('Invalid phone number (must be 8–15 digits)');
            return;
        }
        if (!subSelectedPlanId) {
            alert('Please select a plan');
            return;
        }

        const selectedPlan = hourlyMembershipPlans.find(p => p.id === subSelectedPlanId);
        if (!selectedPlan) {
            alert('Please select a valid plan');
            return;
        }

        try {
            setSavingSub(true);

            if (!cafeId) throw new Error('No cafe selected');

            const amountPaid = parseFloat(subAmountPaid) || selectedPlan.price;
            await ownerApi('/api/owner/membership-checkout', {
                body: {
                    cafe_id: cafeId,
                    customer_name: subCustomerName,
                    customer_phone: subCustomerPhone,
                    items: [{ planId: subSelectedPlanId, quantity: 1 }],
                    final_amount: amountPaid,
                    payment_mode: subPaymentMode,
                },
                fallbackMessage: 'Failed to create membership booking',
            });

            alert('Membership booking created successfully!');
            setShowAddSubModal(false);
            setSubCustomerName('');
            setSubCustomerPhone('');
            setSubSelectedPlanId('');
            setSubAmountPaid('');
            setSubPaymentMode('cash');
            onRefresh();
        } catch (error: unknown) {
            alert('Error creating membership booking: ' + getErrorMessage(error));
        } finally {
            setSavingSub(false);
        }
    };

    const handleDeleteSubscription = async (subId: string, customerName: string) => {
        if (!confirm(`Delete subscription for ${customerName}? This cannot be undone.`)) return;

        try {
            await ownerApi(`/api/owner/subscriptions?id=${subId}`, {
                method: 'DELETE',
                fallbackMessage: 'Failed to delete subscription',
            });
            onRefresh();
        } catch (error: unknown) {
            alert('Error deleting subscription: ' + getErrorMessage(error));
        }
    };

    const openEditModal = (plan: MembershipPlan) => {
        setEditingPlan(plan);
        setNewPlanName(plan.name);
        setNewPlanDescription(plan.description || '');
        setNewPlanPrice(plan.price.toString());
        setNewPlanHours(plan.hours?.toString() || '');
        setNewPlanValidity(plan.validity_days.toString());
        setNewPlanType(normalizePlanType(plan.plan_type));
        setNewPlanUnlimited(plan.is_unlimited === true);
        setNewPlanConsoleType(plan.console_type || 'PC');
        setNewPlanPlayerCount(plan.player_count || 'single');
        setShowPlanModal(true);
    };

    return (
        <div className="pass-desk">
            <div className="pass-content">
              <div className="pass-top">
                <div role="group" aria-label="Membership views">
                    <button aria-pressed={subTab === 'subscriptions'} onClick={() => setSubTab('subscriptions')}>
                        <Users size={17} /> Members <span>{cafeSubscriptions.length}</span>
                    </button>
                    <button aria-pressed={subTab === 'plans'} onClick={() => setSubTab('plans')}>
                        <Ticket size={17} /> Plans <span>{cafeMembershipPlans.length}</span>
                    </button>
                </div>
                <button className="pass-create"
                    onClick={() => {
                        if (subTab === 'plans') {
                            resetForm();
                            setEditingPlan(null);
                            setShowPlanModal(true);
                            return;
                        }

                        // Clearing the form and loading the name list are part
                        // of opening this, not extras: without them the modal
                        // carries the last sale's values and the customer
                        // autocomplete never fills.
                        setSubCustomerName('');
                        setSubCustomerPhone('');
                        setSubSelectedPlanId(hourlyMembershipPlans[0]?.id || '');
                        setSubAmountPaid(hourlyMembershipPlans[0]?.price?.toString() || '');
                        setSubPaymentMode('cash');
                        setSuggestions([]);
                        setShowSuggestions(false);
                        if (cafeId && allCustomers.length === 0) {
                            fetch(`/api/owner/coupons/customers?cafeId=${cafeId}`)
                                .then((r) => r.json())
                                .then((data) => { if (Array.isArray(data)) setAllCustomers(data); });
                        }
                        setShowAddSubModal(true);
                    }}
                >
                    <Plus size={17} /> {subTab === 'plans' ? 'New plan' : 'Sell a pass'}
                </button>
              </div>
              {subTab === 'subscriptions' ? (
                <>
                  <section className="pass-stats" aria-label="Membership overview">
                    {[
                        { title: 'Active passes', value: active.length, detail: cafeSubscriptions.length + ' sold in total', Icon: BadgeCheck },
                        { title: 'Hours remaining', value: durationLabel(hoursOwed), detail: 'Across active hourly passes', Icon: Clock3 },
                        { title: 'Unlimited', value: active.filter(sub => sub.is_unlimited).length, detail: 'Active unlimited passes', Icon: Unlimited },
                        { title: 'Expiring soon', value: expiringSoon.length, detail: 'Within the next 7 days', Icon: CalendarClock },
                    ].map(({title, value, detail, Icon}) => (
                        <div key={title}><h3><Icon size={17} />{title}</h3><strong>{value}</strong><small>{detail}</small></div>
                    ))}
                  </section>

                  <section className="pass-list" aria-label="Member passes">
                    <div className="pass-tools">
                        <label><Search size={17} /><input type="search" aria-label="Find a member" value={search}
                            onChange={e => setSearch(e.target.value)} placeholder="Search name or phone" /></label>
                        <select aria-label="Filter by plan" value={planFilter} onChange={e => setPlanFilter(e.target.value)}>
                            <option value="all">All plans</option>
                            {hourlyMembershipPlans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
                        </select>
                        <button onClick={exportMembersCsv}><Download size={15} /> Export CSV</button>
                    </div>
                    <div className="pass-statuses" role="group" aria-label="Pass status">
                        {statuses.map(status => (
                            <button key={status.id} aria-pressed={statusFilter === status.id} onClick={() => setStatusFilter(status.id)}>
                                {status.label} <span>{status.count}</span>
                            </button>
                        ))}
                        {(search || planFilter !== 'all' || statusFilter !== 'all') &&
                            <button onClick={() => { setSearch(''); setPlanFilter('all'); setStatusFilter('all'); }}>Reset</button>}
                    </div>
                    <div className="pass-head"><span>Member</span><span>Plan</span><span>Time left</span><span>Expires</span><span>Actions</span></div>
                    {!filteredSubscriptions.length && <p className="pass-empty">{cafeSubscriptions.length ? 'No passes match these filters.' : 'Sell a pass to see your first member here.'}</p>}
                    {filteredSubscriptions.map(sub => {
                        const name = sub.customer_name || 'Customer';
                        const plan = sub.membership_plans?.name || 'Membership';
                        const running = activeTimers.has(sub.id);
                        const remaining = hoursLeft(sub);
                        const low = sub.status === 'active' && !sub.is_unlimited && remaining < 1;
                        const expiring = expiringIds.has(sub.id);
                        const expiry = sub.expiry_date ? new Date(sub.expiry_date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
                        const daysLeft = expiring ? Math.ceil((new Date(sub.expiry_date).getTime() - nowMs) / 86400000) : 0;
                        const message = `Hi ${name}, your ${plan} pass expires on ${expiry}. Would you like to renew it?`;
                        return (
                            <article key={sub.id} className="pass-row" data-running={running}>
                                <div className="pass-member">
                                    <i>{name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase()}</i>
                                    <div><b>{name}</b><small>{sub.customer_phone || 'No phone'}</small></div>
                                </div>
                                <div className="pass-type">
                                    <b>{plan}</b><span data-status={sub.status}>{running ? 'Playing now' : sub.status}</span>
                                </div>
                                <div className="pass-time" data-low={low}>
                                    {sub.is_unlimited ? <b><Unlimited size={17} /> Unlimited</b> : <>
                                        <b>{durationLabel(remaining)} <small>/ {sub.hours_purchased || 0}h</small></b>
                                        <div><i style={{ width: Math.min(100, remaining / (sub.hours_purchased || 1) * 100) + '%' }} /></div>
                                    </>}
                                </div>
                                <div className="pass-expiry" data-soon={expiring}>
                                    <time title={expiry}>{expiring ? (daysLeft === 0 ? 'Today' : daysLeft === 1 ? '1 day left' : daysLeft + ' days left') : expiry}</time>
                                    {expiring && (sub.customer_phone ?
                                        <a href={buildWhatsAppUrl(sub.customer_phone, message)} target="_blank" rel="noopener noreferrer"
                                            title="Draft a renewal reminder on WhatsApp"><MessageCircle size={13} /> Remind</a> : <small>Expiring soon</small>)}
                                </div>
                                <div className="pass-actions">
                                    {(running || sub.status === 'active') &&
                                        <button className="pass-timer" onClick={() => running ? onStopTimer(sub.id) : onStartTimer(sub.id)}>
                                            {running ? <Square size={12} fill="currentColor" /> : <Play size={13} fill="currentColor" />}
                                            {running ? 'Stop' : 'Start'}
                                        </button>}
                                    <button title="Edit member" onClick={() => {
                                        setEditWho({id: sub.id, name: sub.customer_name || '', phone: sub.customer_phone || ''});
                                        setEditName(sub.customer_name || '');
                                        setEditPhone(sub.customer_phone || '');
                                    }}><Pencil size={15} /></button>
                                    {!sub.is_unlimited && <button title="Adjust hours" onClick={() => {
                                        setAdjustHoursSub({id: sub.id, name, current: remaining});
                                        setAdjustHoursDelta('');
                                    }}><Timer size={16} /></button>}
                                    <button title="Delete this pass" onClick={() => handleDeleteSubscription(sub.id, sub.customer_name)}><Trash2 size={15} /></button>
                                </div>
                            </article>
                        );
                    })}
                    <footer>{filteredSubscriptions.length} of {cafeSubscriptions.length} passes · Day passes are listed in Bookings</footer>
                  </section>
                </>
              ) : (
                <>
                    <div className="pass-sales">
                        <h2>Plan catalogue</h2>
                        <span>{planSales.length} sold · {money(planRevenueTotal)} collected</span>
                        <button onClick={exportPlansCsv}><Download size={15} /> Export CSV</button>
                    </div>
                    <div className="plan-deck">
                        {!cafeMembershipPlans.length && <p className="pass-empty">Create your first plan to offer it on your café page.</p>}
                        {cafeMembershipPlans.map(plan => {
                            const unlimited = plan.is_unlimited === true;
                            const dayPass = plan.plan_type === 'day_pass';
                            const subsOnPlan = planSales.filter(
                                (sub) => sub.membership_plan_id === plan.id
                            );
                            const sold = subsOnPlan.length;
                            const revenue = subsOnPlan.reduce(
                                (sum, sub) => sum + (Number(sub.amount_paid) || 0), 0
                            );
                            // Hours actually taken off an hourly bundle. An
                            // unlimited pass or a day pass has no hour count to
                            // divide by, so it gets a dash rather than a number
                            // that would only look like an answer.
                            const hoursUsed = subsOnPlan.reduce((sum, sub) => {
                                if (sub.is_unlimited) return sum;
                                const bought = Number(sub.hours_purchased) || 0;
                                const left = Number(sub.hours_remaining) || 0;
                                return sum + Math.max(0, bought - left);
                            }, 0);
                            const effPerHour = !unlimited && !dayPass && hoursUsed > 0
                                ? revenue / hoursUsed
                                : null;
                            const revShare = planRevenueTotal > 0 ? (revenue / planRevenueTotal) * 100 : 0;

                            const Device = plan.console_type?.toLowerCase() === 'pc' ? Monitor : Gamepad2;
                            return (
                                <article className="plan-pass" key={plan.id} data-kind={dayPass ? 'day' : unlimited ? 'unlimited' : 'hours'}>
                                    <header>
                                        <div><Device size={17} />{plan.console_type || 'PC'} · {plan.player_count === 'double' ? '2 players' : '1 player'}</div>
                                        <h3>{plan.name}</h3>
                                        <strong>{money(plan.price)}</strong>
                                        <p>{dayPass ? 'Day pass · until ' + DAY_PASS_END_LABEL : (unlimited ? 'Unlimited' : plan.hours + ' hours') + ' · ' + plan.validity_days + ' days'}</p>
                                    </header>
                                    <div className="plan-data">
                                        <dl>
                                            <div><dt>Sold</dt><dd>{sold}</dd></div>
                                            <div><dt>Revenue</dt><dd>{money(revenue)}</dd></div>
                                            <div><dt>Per hour used</dt><dd>{effPerHour === null ? '—' : money(Math.round(effPerHour))}</dd></div>
                                        </dl>
                                        <div className="plan-share" title={revShare.toFixed(1) + '% of plan revenue'}><i style={{width: revShare + '%'}} /></div>
                                        <div className="pass-actions">
                                            <button title="Edit this plan" onClick={() => openEditModal(plan)}><Pencil size={15} /> Edit plan</button>
                                            <button title="Delete this plan" onClick={() => handleDeletePlan(plan.id)}><Trash2 size={15} /></button>
                                        </div>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </>
              )}
            </div>

            {/* Add/Edit Plan Modal */}
            {showPlanModal && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <Card className="w-full max-w-lg bg-[#111113] border-[#f2f0ea]/10" padding="md">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-bold text-[#f2f0ea]">
                                {editingPlan ? 'Edit Plan' : 'Create New Plan'}
                            </h3>
                            <button aria-label="Close plan form" onClick={() => setShowPlanModal(false)} className="text-[#f2f0ea]/50 hover:text-[#f2f0ea]">
                                <XCircle size={24} />
                            </button>
                        </div>

                        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-2">
                            <Input
                                label="Plan Name"
                                placeholder="e.g. Gold Bundle"
                                value={newPlanName}
                                onChange={setNewPlanName}
                            />

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-[#f2f0ea]/50 mb-1.5 uppercase">Price (₹)</label>
                                    <input
                                        type="number"
                                        className="w-full bg-[#f2f0ea]/[0.06] border-[#f2f0ea]/10 px-3 py-2 text-[#f2f0ea] focus:outline-none focus:border-[#d8ff3c]"
                                        value={newPlanPrice}
                                        onChange={e => setNewPlanPrice(e.target.value)}
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-[#f2f0ea]/50 mb-1.5 uppercase">Validity (Days)</label>
                                    <input
                                        type="number"
                                        className={`w-full bg-[#f2f0ea]/[0.06] border-[#f2f0ea]/10  px-3 py-2 text-[#f2f0ea] focus:outline-none focus:border-[#d8ff3c] ${newPlanType === 'day_pass' ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        value={newPlanType === 'day_pass' ? '1' : newPlanValidity}
                                        disabled={newPlanType === 'day_pass'}
                                        onChange={e => setNewPlanValidity(e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <Select
                                    label="Type"
                                    value={newPlanType}
                                    onChange={(value) => {
                                        const type = normalizePlanType(value);
                                        setNewPlanType(type);
                                        if (type === 'day_pass') setNewPlanValidity('1');
                                    }}
                                    options={[
                                        { value: 'hourly_package', label: 'Hourly Bundle' },
                                        { value: 'day_pass', label: 'Day Pass' }
                                    ]}
                                />
                                {isHourlyPlan(newPlanType) && (
                                    <div>
                                        <label className="block text-xs font-semibold text-[#f2f0ea]/50 mb-1.5 uppercase">Hours</label>
                                        <input
                                            type="number"
                                            disabled={newPlanUnlimited}
                                            placeholder={newPlanUnlimited ? 'No limit' : ''}
                                            className="w-full bg-[#f2f0ea]/[0.06] border-[#f2f0ea]/10 px-3 py-2 text-[#f2f0ea] focus:outline-none focus:border-[#d8ff3c] disabled:opacity-40"
                                            value={newPlanUnlimited ? '' : newPlanHours}
                                            onChange={e => setNewPlanHours(e.target.value)}
                                        />
                                    </div>
                                )}
                            </div>

                            {isHourlyPlan(newPlanType) && (
                                <label className="flex items-start gap-2.5 border border-[#f2f0ea]/10 bg-[#111113] px-3 py-2.5 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={newPlanUnlimited}
                                        onChange={e => setNewPlanUnlimited(e.target.checked)}
                                        className="mt-0.5 accent-[#d8ff3c]"
                                    />
                                    <span>
                                        <span className="block text-sm font-medium text-[#f2f0ea]">Unlimited play</span>
                                        <span className="block text-[11px] text-[#f2f0ea]/50 leading-relaxed">
                                            No hours are deducted and the PC shows no countdown. Members on this
                                            plan play until they end the session themselves.
                                        </span>
                                    </span>
                                </label>
                            )}

                            <div className="grid grid-cols-2 gap-4">
                                <Select
                                    label="Console"
                                    value={newPlanConsoleType}
                                    onChange={setNewPlanConsoleType}
                                    options={[
                                        { value: 'PC', label: 'PC' },
                                        { value: 'PS5', label: 'PS5' },
                                        { value: 'PS4', label: 'PS4' },
                                        { value: 'Xbox', label: 'Xbox' },
                                        { value: 'VR', label: 'VR' },
                                        { value: 'Steering Wheel', label: 'Steering Wheel' },
                                        { value: 'Racing Sim', label: 'Racing Sim' },
                                        { value: 'Pool', label: 'Pool' },
                                        { value: 'Snooker', label: 'Snooker' },
                                        { value: 'Arcade', label: 'Arcade' },
                                    ]}
                                />
                                <Select
                                    label="Players"
                                    value={newPlanPlayerCount}
                                    onChange={setNewPlanPlayerCount}
                                    options={[
                                        { value: 'single', label: 'Single Player' },
                                        { value: 'double', label: 'Double Player' }
                                    ]}
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-semibold text-[#f2f0ea]/50 mb-1.5 uppercase">Description</label>
                                <textarea
                                    className="w-full bg-[#f2f0ea]/[0.06] border-[#f2f0ea]/10 px-3 py-2 text-[#f2f0ea] focus:outline-none focus:border-[#d8ff3c] h-20 text-sm resize-none"
                                    placeholder="Optional details..."
                                    value={newPlanDescription}
                                    onChange={e => setNewPlanDescription(e.target.value)}
                                />
                            </div>
                        </div>

                        <div className="flex gap-3 mt-8 pt-4 border-t border-[#f2f0ea]/10">
                            <Button
                                variant="secondary"
                                onClick={() => setShowPlanModal(false)}
                                className="flex-1"
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="primary"
                                onClick={handleSavePlan}
                                disabled={savingPlan}
                                className="flex-1"
                            >
                                {savingPlan ? 'Saving...' : 'Save Plan'}
                            </Button>
                        </div>
                    </Card>
                </div>
            )}

            {/* Adjust Hours Modal */}
            {editWho && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <Card className="w-full max-w-sm bg-[#111113] border-[#f2f0ea]/10" padding="md">
                        <h3 className="text-base font-semibold text-[#f2f0ea] mb-1">Correct the details</h3>
                        <p className="text-xs text-[#f2f0ea]/50 mb-4">
                            The number is how a member is found when they scan a PC — a wrong digit and
                            their plan cannot be used at the machine.
                        </p>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-medium text-[#f2f0ea]/50 mb-1">Name</label>
                                <input
                                    type="text"
                                    value={editName}
                                    onChange={e => setEditName(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] text-sm focus:outline-none focus:border-[#d8ff3c]"
                                    autoFocus
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-[#f2f0ea]/50 mb-1">Mobile number</label>
                                <input
                                    type="tel"
                                    inputMode="numeric"
                                    maxLength={10}
                                    value={editPhone}
                                    onChange={e => setEditPhone(e.target.value.replace(/\D/g, ''))}
                                    className="w-full px-3 py-2 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] text-sm font-mono focus:outline-none focus:border-[#d8ff3c]"
                                />
                                {editPhone.length > 0 && editPhone.length !== 10 && (
                                    <p className="text-[11px] text-[#ff5c2b] mt-1">{editPhone.length} of 10 digits</p>
                                )}
                            </div>
                            <div className="flex gap-2 pt-2">
                                <Button variant="secondary" onClick={() => setEditWho(null)} className="flex-1">Cancel</Button>
                                <Button
                                    variant="primary"
                                    onClick={handleSaveWho}
                                    disabled={editSaving || editName.trim().length < 2 || editPhone.length !== 10}
                                    className="flex-1"
                                >
                                    {editSaving ? 'Saving…' : 'Save'}
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>
            )}

            {adjustHoursSub && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <Card className="w-full max-w-sm bg-[#111113] border-[#f2f0ea]/10" padding="md">
                        <h3 className="text-base font-semibold text-[#f2f0ea] mb-1">Adjust Hours</h3>
                        <p className="text-xs text-[#f2f0ea]/50 mb-4">{adjustHoursSub.name} · Current: <span className="text-[#f2f0ea] font-medium">{adjustHoursSub.current.toFixed(2)}h</span></p>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-medium text-[#f2f0ea]/50 mb-1">Add (+) or Remove (−) hours</label>
                                <input
                                    type="number"
                                    step="0.25"
                                    placeholder="e.g. 2 or -1.5"
                                    value={adjustHoursDelta}
                                    onChange={e => setAdjustHoursDelta(e.target.value)}
                                    className="w-full px-3 py-2 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] text-sm focus:outline-none focus:border-[#d8ff3c]"
                                    autoFocus
                                />
                                {adjustHoursDelta && !isNaN(parseFloat(adjustHoursDelta)) && (
                                    <p className="text-xs text-[#f2f0ea]/50 mt-1">
                                        New balance: <span className="text-[#f2f0ea] font-medium">{Math.max(0, adjustHoursSub.current + parseFloat(adjustHoursDelta)).toFixed(2)}h</span>
                                    </p>
                                )}
                            </div>
                            <div className="flex gap-2 pt-2">
                                <Button variant="secondary" onClick={() => setAdjustHoursSub(null)} className="flex-1">Cancel</Button>
                                <Button variant="primary" onClick={handleAdjustHours} disabled={adjustHoursSaving || !adjustHoursDelta} className="flex-1">
                                    {adjustHoursSaving ? 'Saving…' : 'Apply'}
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>
            )}

            {/* Add Subscription Modal */}
            {showAddSubModal && (
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
                    <Card className="w-full max-w-lg bg-[#111113] border-[#f2f0ea]/10" padding="md">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-lg font-bold text-[#f2f0ea]">Sell a pass</h3>
                            <button aria-label="Close sale form" onClick={() => setShowAddSubModal(false)} className="text-[#f2f0ea]/50 hover:text-[#f2f0ea]">
                                <XCircle size={24} />
                            </button>
                        </div>

                        <div className="space-y-4">
                            {/* Customer Name with autocomplete */}
                            <div className="relative">
                                <label className="block text-xs font-semibold text-[#f2f0ea]/50 mb-1.5 uppercase">Customer Name</label>
                                <input
                                    type="text"
                                    placeholder="Enter customer name"
                                    value={subCustomerName}
                                    autoComplete="off"
                                    onChange={e => {
                                        const val = e.target.value;
                                        setSubCustomerName(val);
                                        if (val.trim().length > 0) {
                                            const filtered = allCustomers.filter(c =>
                                                c.name.toLowerCase().includes(val.toLowerCase())
                                            ).slice(0, 6);
                                            setSuggestions(filtered);
                                            setShowSuggestions(filtered.length > 0);
                                        } else {
                                            setSuggestions([]);
                                            setShowSuggestions(false);
                                        }
                                    }}
                                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                                    onFocus={() => {
                                        if (suggestions.length > 0) setShowSuggestions(true);
                                    }}
                                    className="w-full px-3 py-2 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 text-[#f2f0ea] placeholder-[#f2f0ea]/40 focus:outline-none focus:border-[#d8ff3c] text-sm"
                                />
                                {showSuggestions && suggestions.length > 0 && (
                                    <div className="absolute z-50 w-full mt-1 bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 overflow-hidden">
                                        {suggestions.map((c, i) => (
                                            <button
                                                key={i}
                                                type="button"
                                                onMouseDown={() => {
                                                    setSubCustomerName(c.name);
                                                    setSubCustomerPhone(c.phone);
                                                    setSuggestions([]);
                                                    setShowSuggestions(false);
                                                }}
                                                className="w-full px-3 py-2.5 text-left hover:bg-[#f2f0ea]/[0.08] flex justify-between items-center"
                                            >
                                                <span className="text-[#f2f0ea] text-sm font-medium">{c.name}</span>
                                                <span className="text-[#f2f0ea]/50 text-xs">{c.phone}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div>
                                <Input
                                    label="Phone Number"
                                    placeholder="Enter phone number (10 digits)"
                                    value={subCustomerPhone}
                                    onChange={v => setSubCustomerPhone(v.replace(/[^\d+\-\s()]/g, '').slice(0, 15))}
                                    type="tel"
                                />

                                {accountState === 'yes' && (
                                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#d8ff3c]">
                                        <CheckCircle2 size={13} />
                                        Has a BookMyGame account — the hours will show in their app.
                                    </div>
                                )}

                                {accountState === 'no' && (
                                    <div className="mt-1.5 flex items-start gap-1.5 text-[11px] text-[#ff5c2b]/90">
                                        <AlertTriangle size={13} className="mt-0.5 shrink-0 text-[#ff5c2b]" />
                                        <span>
                                            No account on this number yet. The membership still works at the
                                            counter — ask them to sign up with <span className="font-semibold">this same number</span> to
                                            see their hours in the app.
                                        </span>
                                    </div>
                                )}

                                {accountState === 'checking' && (
                                    <div className="mt-1.5 text-[11px] text-[#f2f0ea]/40">Checking…</div>
                                )}
                            </div>

                            <Select
                                label="Membership Plan"
                                value={subSelectedPlanId}
                                onChange={(val) => {
                                    setSubSelectedPlanId(val);
                                    const plan = hourlyMembershipPlans.find(p => p.id === val);
                                    if (plan) setSubAmountPaid(plan.price.toString());
                                }}
                                options={hourlyMembershipPlans.map(p => ({
                                    value: p.id,
                                    label: `${p.name} · ${money(p.price)} (${p.is_unlimited ? 'Unlimited' : p.hours + 'h'})`
                                }))}
                            />

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-[#f2f0ea]/50 mb-1.5 uppercase">Amount Paid (₹)</label>
                                    <input
                                        type="number"
                                        className="w-full bg-[#f2f0ea]/[0.06] border border-[#f2f0ea]/10 px-3 py-2 text-[#f2f0ea] focus:outline-none focus:border-[#d8ff3c]"
                                        value={subAmountPaid}
                                        onChange={e => setSubAmountPaid(e.target.value)}
                                    />
                                </div>
                                <Select
                                    label="Payment Mode"
                                    value={subPaymentMode}
                                    onChange={setSubPaymentMode}
                                    options={[
                                        { value: 'cash', label: 'Cash' },
                                        { value: 'upi', label: 'UPI' },
                                    ]}
                                />
                            </div>

                            {subSelectedPlanId && (() => {
                                const plan = hourlyMembershipPlans.find(p => p.id === subSelectedPlanId);
                                if (!plan) return null;
                                return (
                                    <div className="pass-preview">
                                        <div className="text-xs text-[#f2f0ea]/50 mb-2 font-semibold uppercase">Plan Summary</div>
                                        <div className="grid grid-cols-3 gap-2 text-sm">
                                            <div>
                                                <span className="text-[#f2f0ea]/40">Hours:</span>{' '}
                                                <span className="text-[#f2f0ea] font-medium">{plan.is_unlimited ? 'Unlimited' : plan.hours}</span>
                                            </div>
                                            <div>
                                                <span className="text-[#f2f0ea]/40">Valid:</span>{' '}
                                                <span className="text-[#f2f0ea] font-medium">{plan.validity_days} days</span>
                                            </div>
                                            <div>
                                                <span className="text-[#f2f0ea]/40">Console:</span>{' '}
                                                <span className="text-[#f2f0ea] font-medium">{plan.console_type}</span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })()}
                        </div>

                        <div className="flex gap-3 mt-8 pt-4 border-t border-[#f2f0ea]/10">
                            <Button
                                variant="secondary"
                                onClick={() => setShowAddSubModal(false)}
                                className="flex-1"
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="primary"
                                onClick={handleAddSubscription}
                                disabled={savingSub}
                                className="flex-1"
                            >
                                {savingSub ? 'Creating…' : 'Create pass'}
                            </Button>
                        </div>
                    </Card>
                </div>
            )}

            <WhatToFix items={insights} />
        </div>
    );
}
