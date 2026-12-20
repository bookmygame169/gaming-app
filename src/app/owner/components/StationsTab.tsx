'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { floorState, type FloorState } from '@/lib/ownerAvailability';
import { PcManagePanel, type ManagedPc } from './PcManagePanel';
import { StationPlayRequests } from './StationPlayRequests';
import { groupIcons, stationGroup, StationDevice } from './StationDevice';
import { Wrench, Power, LockKeyhole, Trash2, Pencil, Plus, Search, Layers, MonitorPlay, CircleCheck, Download, ChevronDown, X } from 'lucide-react';
import React, { useState } from 'react';
import { getBookingItemDurationMinutes, isBookingActiveNow, isBookingItemActiveNow } from '@/lib/bookingFilters';
import { isBillableRevenueBooking } from '@/lib/ownerRevenue';
import { WhatToFix, type Insight } from './consoleUi';
import { CafeRow, BookingRow } from '../types';

interface StationsTabProps {
    currentCafe: CafeRow | null;
    bookings: BookingRow[];
    stationPricing: Record<string, any>;
    liveStations: ReadonlyArray<ManagedPc>;
    onPcChanged: () => void;
    poweredOffStations: Set<string>;
    maintenanceStations?: Set<string>;
    isMobile?: boolean;
    onTogglePower: (stationName: string) => void;
    onToggleMaintenance?: (stationName: string) => void;
    onEditPricing: (station: any) => void;
    onDeleteStation: (station: { name: string; displayName: string; type: string }) => void;
    onAddStation: () => void;
    onSetupLock?: (station: { name: string; displayName: string; type: string }) => void;
    theme: any;
    /**
     * Which half of this page to show. "floor" is the stations themselves and
     * anyone waiting at one; "earnings" is how each kind of machine pays its
     * way. They were one long page with the PC-lock tools in between, which is
     * what made the Stations tab hard to find anything in.
     */
    view?: 'floor' | 'earnings';
}

function parseStartMinutes(startTime: string): number | null {
    const m = startTime.match(/(\d{1,2}):(\d{2})\s*(am|pm)?/i);
    if (!m) return null;
    let h = parseInt(m[1]);
    const min = parseInt(m[2]);
    const p = m[3]?.toLowerCase();
    if (p === 'pm' && h !== 12) h += 12;
    else if (p === 'am' && h === 12) h = 0;
    return h * 60 + min;
}

function formatEndTime(startMin: number, duration: number): string {
    const endMin = (startMin + duration) % 1440;
    const h = Math.floor(endMin / 60);
    const m = endMin % 60;
    const p = h >= 12 ? 'pm' : 'am';
    const h12 = h === 0 ? 12 : h > 12 ? h - 12 : h;
    return `${h12}:${m.toString().padStart(2, '0')} ${p}`;
}

function getAssignedStations(title: string | null | undefined): string[] {
    const stationPart = title?.split('|')[1]?.trim();
    if (!stationPart) return [];

    return stationPart
        .split(',')
        .map((station) => station.trim().toLowerCase())
        .filter(Boolean);
}

function getOccupiedUnits(consoleType: string, quantity: number | null | undefined): number {
    const normalized = consoleType.toLowerCase();
    if (normalized === 'ps5' || normalized === 'ps4' || normalized === 'xbox') {
        return 1;
    }

    return Math.max(1, quantity || 1);
}

export function StationsTab({
    currentCafe,
    bookings,
    stationPricing,
    liveStations,
    onPcChanged,
    poweredOffStations,
    maintenanceStations = new Set(),
    onTogglePower,
    onToggleMaintenance,
    onEditPricing,
    onDeleteStation,
    onAddStation,
    onSetupLock,
    view = 'floor',
}: StationsTabProps) {
    const [selected, setSelected] = useState<string | null>(null);
    const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
    const [stationSearch, setStationSearch] = useState('');
    const [stationTypeFilter, setStationTypeFilter] = useState('all');
    const [stationStatusFilter, setStationStatusFilter] = useState('all');

    if (!currentCafe) return null;

    const consoleTypes = [
        { id: 'pc', key: 'pc_count', name: 'PC', icon: '🖥️', bgColor: 'rgba(216, 255, 60, 0.15)', color: '#d8ff3c' },
        { id: 'ps5', key: 'ps5_count', name: 'PS5', icon: '🎮', bgColor: 'rgba(216, 255, 60, 0.15)', color: '#d8ff3c' },
        { id: 'ps4', key: 'ps4_count', name: 'PS4', icon: '🎮', bgColor: 'rgba(216, 255, 60, 0.15)', color: '#d8ff3c' },
        { id: 'xbox', key: 'xbox_count', name: 'Xbox', icon: '🎮', bgColor: 'rgba(216, 255, 60, 0.15)', color: '#d8ff3c' },
        { id: 'vr', key: 'vr_count', name: 'VR', icon: '🥽', bgColor: 'rgba(236, 72, 153, 0.15)', color: '#ec4899' },
        { id: 'steering', key: 'steering_wheel_count', name: 'Steering Wheel', icon: '🏎️', bgColor: 'rgba(251, 146, 60, 0.15)', color: '#fb923c' },
        { id: 'racing_sim', key: 'racing_sim_count', name: 'Racing Sim', icon: '🏁', bgColor: 'rgba(255, 69, 0, 0.15)', color: '#ff4500' },
        { id: 'pool', key: 'pool_count', name: 'Pool', icon: '🎱', bgColor: 'rgba(255,165,60,.15)', color: '#ffa53c' },
        { id: 'snooker', key: 'snooker_count', name: 'Snooker', icon: '🎱', bgColor: 'rgba(132, 204, 22, 0.15)', color: '#84cc16' },
        { id: 'arcade', key: 'arcade_count', name: 'Arcade', icon: '🕹️', bgColor: 'rgba(255, 92, 43, 0.15)', color: '#ff5c2b' },
    ];

    // --- Real-time occupancy ---
    // Build stationOccupancy: stationId → { customerName, endTime }
    // based on today's in-progress bookings only
    const activeByConsole = new Map<string, { customerName: string; endTime: string }[]>();
    const stationOccupancy = new Map<string, { customerName: string; endTime: string }>();

    bookings
        .filter(b => isBookingActiveNow(b))
        .forEach(b => {
            const customerName = b.customer_name || b.user_name || 'Customer';
            (b.booking_items || []).forEach(item => {
                if (!isBookingItemActiveNow(b, item)) return;
                if (!item.console) return;
                const ct = item.console.toLowerCase();
                const itemDuration = getBookingItemDurationMinutes(item, b.duration || 60);
                let endTimeStr = '';
                if (b.start_time) {
                    const startMin = parseStartMinutes(b.start_time);
                    if (startMin !== null) endTimeStr = formatEndTime(startMin, itemDuration);
                }

                const assignedStations = getAssignedStations(item.title);
                if (assignedStations.length > 0) {
                    assignedStations.forEach((stationName) => {
                        stationOccupancy.set(stationName, { customerName, endTime: endTimeStr });
                    });
                    return;
                }

                const qty = getOccupiedUnits(ct, item.quantity);
                const existing = activeByConsole.get(ct) || [];
                for (let i = 0; i < qty; i++) {
                    existing.push({ customerName, endTime: endTimeStr });
                }
                activeByConsole.set(ct, existing);
            });
        });

    // Map stationId (e.g. "ps5-01") → session info
    activeByConsole.forEach((sessions, consoleType) => {
        const consoleMeta = consoleTypes.find((entry) => entry.id === consoleType);
        const totalStationsForType = consoleMeta ? ((currentCafe as any)[consoleMeta.key] || 0) : 0;
        let sessionIndex = 0;

        for (let index = 1; index <= totalStationsForType && sessionIndex < sessions.length; index += 1) {
            const stationId = `${consoleType}-${String(index).padStart(2, '0')}`;
            if (stationOccupancy.has(stationId)) continue;

            stationOccupancy.set(stationId, sessions[sessionIndex]);
            sessionIndex += 1;
        }
    });

    // ── seven days of earning, per station ──
    //
    // Attribution is honest about what it can know. A booking that named its
    // machine is credited to that machine. One that did not — every booking
    // before Billing started sending a station — is spread evenly across the
    // stations of its console type, because that is what physically happened:
    // somebody sat at one of them and there is no record of which.
    const OPEN_HOURS_PER_DAY = (() => {
        const match = (currentCafe as any)?.opening_hours?.match(
            /(\d{1,2})(?::\d{2})?\s*(AM|PM)\s*[-–]\s*(\d{1,2})(?::\d{2})?\s*(AM|PM)/i
        );
        if (!match) return 12;
        let open = parseInt(match[1], 10);
        let close = parseInt(match[3], 10);
        if (match[2].toUpperCase() === 'PM' && open !== 12) open += 12;
        else if (match[2].toUpperCase() === 'AM' && open === 12) open = 0;
        if (match[4].toUpperCase() === 'PM' && close !== 12) close += 12;
        else if (match[4].toUpperCase() === 'AM' && close === 12) close = 0;
        const span = close - open;
        return span > 0 ? span : 12;
    })();

    // Both ends. Without an upper bound an advance booking for next Friday
    // counts as revenue this station has already earned.
    const todayIso = new Date().toISOString().slice(0, 10);
    const weekAgoIso = (() => {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        return d.toISOString().slice(0, 10);
    })();

    const stationWeek = new Map<string, { minutes: number; revenue: number }>();
    const typeWeek = new Map<string, { minutes: number; revenue: number }>();

    bookings
        // The same filter Reports counts revenue through. Without it these two
        // screens quote different figures for the same week, and the one that
        // is wrong is whichever the owner is not looking at.
        .filter((b) => isBillableRevenueBooking(b)
            && !b.deleted_at
            && (b.booking_date || '') >= weekAgoIso
            && (b.booking_date || '') <= todayIso
            && b.status !== 'cancelled')
        .forEach((b) => {
            (b.booking_items || []).forEach((item) => {
                if (!item.console) return;
                const minutes = getBookingItemDurationMinutes(item, b.duration || 60);
                // A membership session holds the machine but was paid for on the
                // plan, not at the station — Reports leaves it out of console
                // revenue for that reason. It still occupies the hours.
                const revenue = b.source === 'membership' ? 0 : Number(item.price) || 0;
                const named = getAssignedStations(item.title);
                if (named.length > 0) {
                    named.forEach((name) => {
                        const bucket = stationWeek.get(name) || { minutes: 0, revenue: 0 };
                        bucket.minutes += minutes / named.length;
                        bucket.revenue += revenue / named.length;
                        stationWeek.set(name, bucket);
                    });
                } else {
                    const key = item.console.toLowerCase();
                    const bucket = typeWeek.get(key) || { minutes: 0, revenue: 0 };
                    bucket.minutes += minutes;
                    bucket.revenue += revenue;
                    typeWeek.set(key, bucket);
                }
            });
        });

    // Generate stations list
    const allStations: any[] = [];
    consoleTypes.forEach((consoleType) => {
        const count = (currentCafe as any)[consoleType.key] || 0;
        for (let i = 1; i <= count; i++) {
            const stationName = `${consoleType.id}-${String(i).padStart(2, '0')}`;
            allStations.push({
                id: stationName,
                name: stationName,
                displayName: `${consoleType.name}-${String(i).padStart(2, '0')}`,
                type: consoleType.name,
                icon: consoleType.icon,
                bgColor: consoleType.bgColor,
                color: consoleType.color,
            });
        }
    });

    /** This station's week: what it was named on, plus its share of the rest. */
    const weekFor = (stationName: string, consoleType: string) => {
        const named = stationWeek.get(stationName) || { minutes: 0, revenue: 0 };
        const pool = typeWeek.get(consoleType.toLowerCase());
        const peers = allStations.filter(
            (st) => String(st.name).split('-')[0] === consoleType.toLowerCase()
        ).length || 1;
        const minutes = named.minutes + (pool ? pool.minutes / peers : 0);
        const revenue = named.revenue + (pool ? pool.revenue / peers : 0);
        const openHours = OPEN_HOURS_PER_DAY * 7;
        return {
            hours: minutes / 60,
            revenue,
            util: openHours > 0 ? Math.min(100, Math.round((minutes / 60 / openHours) * 100)) : 0,
            perOpenHour: openHours > 0 ? revenue / openHours : 0,
        };
    };

    /** Each console type's earning per hour the café is open. */
    const yieldByType = (() => {
        const byType = new Map<string, { label: string; count: number; revenue: number }>();
        allStations.forEach((st) => {
            const key = String(st.name).split('-')[0];
            const entry = byType.get(key) || { label: st.type, count: 0, revenue: 0 };
            entry.count += 1;
            entry.revenue += weekFor(st.name, key).revenue;
            byType.set(key, entry);
        });
        const openHours = OPEN_HOURS_PER_DAY * 7;
        return [...byType.entries()]
            .map(([type, v]) => ({
                type,
                ...v,
                // Per open hour of the whole type, not per station: two idle PCs
                // and one busy one is a worse business than one busy PC.
                perOpenHour: openHours > 0 && v.count > 0 ? v.revenue / (openHours * v.count) : 0,
            }))
            .filter((r) => r.count > 0)
            .sort((a, b) => b.perOpenHour - a.perOpenHour);
    })();
    const bestYield = Math.max(1, ...yieldByType.map((r) => r.perOpenHour));


    const exportStationsCsv = () => {
        const header = ['Station', 'Type', 'Rate', 'Status', 'Hours 7d', 'Utilisation %', 'Revenue 7d', 'Per open hour'];
        const rows = filteredStations.map((st) => {
            const w = weekFor(st.name, String(st.name).split('-')[0]);
            const state = states.get(st.name)!.toLowerCase();
            return [
                String(st.name).toUpperCase(),
                st.type,
                String(hourlyRateFor(st) || ''),
                state,
                w.hours.toFixed(1),
                String(w.util),
                String(Math.round(w.revenue)),
                String(Math.round(w.perOpenHour)),
            ];
        });
        const escape = (cell: string) => `"${String(cell).replace(/"/g, '""')}"`;
        const csv = [header, ...rows].map((cols) => cols.map(escape).join(',')).join('\n');
        const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `stations-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    // Resolve each station once so counts, filters and cards always agree.
    const devices = new Map(liveStations.map(row => [row.station_name.trim().toLowerCase(), row]));
    const stateFor = (station: { name: string; type: string }) => floorState(
        maintenanceStations.has(station.name), poweredOffStations.has(station.name),
        stationOccupancy.has(station.name) || (devices.get(station.name)?.online === true && devices.get(station.name)?.status === 'unlocked'), station.type === 'PC', devices.get(station.name)?.online
    );
    const states = new Map<string, FloorState>(allStations.map(station => [station.name, stateFor(station)]));
    const totalStations = allStations.length;
    const occupiedCount = allStations.filter(station => states.get(station.name) === 'In use').length;
    const freeCount = allStations.filter(station => states.get(station.name) === 'Free').length;
    const unavailableCount = totalStations - occupiedCount - freeCount;

    const selectedStation = allStations.find(station => station.name === selected);
    const pc = selectedStation?.type === 'PC' ? devices.get(selectedStation.name) : undefined;
    const selectedWeek = selectedStation && weekFor(selectedStation.name, selectedStation.name.split('-')[0]);
    const filteredStations = allStations.filter(station => {
        const matchesSearch =
            station.name.toLowerCase().includes(stationSearch.toLowerCase()) ||
            station.type.toLowerCase().includes(stationSearch.toLowerCase()) ||
            station.displayName.toLowerCase().includes(stationSearch.toLowerCase()) ||
            devices.get(station.name)?.display_name?.toLowerCase().includes(stationSearch.toLowerCase()) ||
            stationGroup(station.type).toLowerCase().includes(stationSearch.toLowerCase());
        const matchesType = stationTypeFilter === 'all' || station.type === stationTypeFilter;

        const state = states.get(station.name);
        const matchesStatus = stationStatusFilter === 'all' ||
            (stationStatusFilter === 'occupied' && state === 'In use') ||
            (stationStatusFilter === 'free' && state === 'Free') ||
            (stationStatusFilter === 'unavailable' && state !== 'Free' && state !== 'In use');

        return matchesSearch && matchesType && matchesStatus;
    });


    /** The hourly rate for a station, whatever shape its pricing row takes. */
    const hourlyRateFor = (station: any) => {
        const saved = stationPricing[station.name];
        if (!saved) return null;
        if (['PS5', 'Xbox'].includes(station.type)) return saved.controller_1_full_hour ?? null;
        if (station.type === 'PS4') return saved.single_player_rate ?? null;
        return saved.hourly_rate ?? null;
    };

    const notEarning = allStations.filter(
        (station) => poweredOffStations.has(station.name) || maintenanceStations.has(station.name)
    );

    /** What this week's numbers say about the floor, when they say anything. */
    const insights: Insight[] = (() => {
        const out: Insight[] = [];
        const ranked = yieldByType.filter((r) => r.revenue > 0 || r.count > 0);

        // The gap between the best and worst kind of machine, per hour open.
        if (ranked.length >= 2) {
            const best = ranked[0];
            const worst = ranked[ranked.length - 1];
            if (best.perOpenHour > 0 && best.perOpenHour >= worst.perOpenHour * 3) {
                out.push({
                    id: 'yield-gap',
                    tone: 'orange',
                    title: `${worst.label} earns ₹${Math.round(worst.perOpenHour)} an open hour against ${best.label}'s ₹${Math.round(best.perOpenHour)}`,
                    // A multiple against zero is not a multiple. Say it plainly
                    // instead of dividing by a guard and reporting the guard.
                    detail: worst.perOpenHour < 1
                        ? `${worst.count} ${worst.count === 1 ? 'machine' : 'machines'} took nothing at all in seven days, while ${best.label} returned ₹${Math.round(best.perOpenHour)} for every hour the doors were open.`
                        : `${worst.count} ${worst.count === 1 ? 'machine' : 'machines'} taking ₹${Math.round(worst.revenue).toLocaleString('en-IN')} in seven days. The floor space earns ${Math.round(best.perOpenHour / worst.perOpenHour)}× more as ${best.label}.`,
                });
            }
        }

        // Busy and still not paying for itself — usually a membership sitting on it.
        const soaked = filteredStations
            .map((st) => ({ st, w: weekFor(st.name, String(st.name).split('-')[0]) }))
            .filter(({ w }) => w.util >= 40 && w.perOpenHour < 10)
            .sort((a, b) => b.w.util - a.w.util)[0];
        if (soaked) {
            out.push({
                id: 'busy-not-earning',
                tone: 'orange',
                title: `${String(soaked.st.name).toUpperCase()} is occupied ${soaked.w.util}% of opening hours and returns ₹${Math.round(soaked.w.perOpenHour)} an hour`,
                detail: `${soaked.w.hours.toFixed(0)} hours used for ₹${Math.round(soaked.w.revenue).toLocaleString('en-IN')}. Usually an unlimited pass holding a machine that walk-ins would pay for.`,
            });
        }

        // Machines that took nothing at all.
        const idle = filteredStations.filter(
            (st) => weekFor(st.name, String(st.name).split('-')[0]).revenue === 0
        );
        if (idle.length > 0) {
            out.push({
                id: 'idle',
                tone: idle.length > 2 ? 'orange' : 'ink',
                title: `${idle.length} ${idle.length === 1 ? 'station' : 'stations'} took nothing in seven days`,
                detail: `${idle.slice(0, 4).map((st) => String(st.name).toUpperCase()).join(', ')}${idle.length > 4 ? ` and ${idle.length - 4} more` : ''}. Worth knowing whether they are broken, off the booking list, or simply never chosen.`,
            });
        }

        // Not earning because somebody switched them off.
        if (notEarning.length > 0) {
            out.push({
                id: 'off-floor',
                tone: 'orange',
                title: `${notEarning.length} ${notEarning.length === 1 ? 'machine is' : 'machines are'} off the floor`,
                detail: 'Powered off or in maintenance, so they cannot be booked. Every hour one stays down is an hour of rent it does not pay.',
            });
        }

        return out;
    })();

    const typeCounts = consoleTypes
        .map((entry) => ({
            id: entry.name,
            label: entry.name.toUpperCase(),
            n: allStations.filter((station) => station.type === entry.name).length,
        }))
        .filter((entry) => entry.n > 0);

    const kpis = [
        { id: 'all', label: 'All stations', count: totalStations, Icon: Layers },
        { id: 'occupied', label: 'In use', count: occupiedCount, Icon: MonitorPlay },
        { id: 'free', label: 'Free', count: freeCount, Icon: CircleCheck },
        { id: 'unavailable', label: 'Unavailable', count: unavailableCount, Icon: Wrench },
    ];

    if (view === 'earnings') {
        return (
            <div className="station-earnings">
                {yieldByType.length === 0 && insights.length === 0 && (
                    <p className="border border-[#f2f0ea]/10 bg-[#111113] px-4 py-6 text-center text-[12px] text-[#f2f0ea]/40">
                        Nothing to show yet. This fills in once stations have a week of bookings.
                    </p>
                )}
                {yieldByType.length > 0 && (
                    <section className="station-yield">
                        <header><h2>Revenue per open hour</h2><span>Last 7 days</span></header>
                        {yieldByType.map(row => (
                            <div key={row.type}>
                                <b>{row.label}</b>
                                <strong>₹{Math.round(row.perOpenHour).toLocaleString('en-IN')}/hr</strong>
                                <span>{row.count} {row.count === 1 ? 'station' : 'stations'} · ₹{Math.round(row.revenue).toLocaleString('en-IN')} earned</span>
                                <progress value={row.perOpenHour} max={bestYield} aria-label={row.label + ' relative hourly revenue'} />
                            </div>
                        ))}
                    </section>
                )}
                <WhatToFix items={insights} />
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-[18px]">
            {/* First on the page: everything else here can wait, and a person
                sat at a locked PC cannot. Renders nothing when the queue is
                empty. */}
            {currentCafe?.id && <StationPlayRequests cafeId={currentCafe.id} />}

            <div className="station-totals" role="group" aria-label="Filter by booking status">
                {kpis.map(({ id, label, count, Icon }) => (
                    <button key={id} type="button" aria-pressed={stationStatusFilter === id}
                        onClick={() => { setStationStatusFilter(stationStatusFilter === id ? 'all' : id); setCollapsed(new Set()); }}>
                        <Icon size={18} />{label}<strong>{count}</strong>
                    </button>
                ))}
            </div>
            <div className="station-tools">
                <label><Search size={16} /><input type="search" value={stationSearch}
                    onChange={e => { setStationSearch(e.target.value); setCollapsed(new Set()); }} placeholder="Find a station" aria-label="Find a station" /></label>
                <select aria-label="Station type" value={stationTypeFilter} onChange={e => { setStationTypeFilter(e.target.value); setCollapsed(new Set()); }}>
                    <option value="all">All types ({totalStations})</option>
                    {typeCounts.map(entry => <option key={entry.id} value={entry.id}>{entry.label} ({entry.n})</option>)}
                </select>
                <button type="button" onClick={onAddStation}><Plus size={17} /> Add station</button>
            </div>
            {!filteredStations.length && (
                <div className="py-8 text-center text-sm text-white/65">
                    {totalStations ? <>No stations match these filters. <button className="underline" onClick={() => {
                        setStationSearch(''); setStationStatusFilter('all'); setStationTypeFilter('all');
                    }}>Clear filters</button></> : 'Add your first station to set up the floor.'}
                </div>
            )}
            {Array.from(new Set(filteredStations.map(station => stationGroup(station.type)))).map(group => {
                const members = filteredStations.filter(station => stationGroup(station.type) === group);
                const free = members.filter(station => states.get(station.name) === 'Free').length;
                const unavailable = members.filter(station => !['Free', 'In use'].includes(states.get(station.name)!)).length;
                const Icon = groupIcons[group] ?? Layers;
                const open = !collapsed.has(group);
                return (
                    <section className="floor-group" key={group} aria-label={group}>
                        <h3>
                            <button type="button" aria-expanded={open} onClick={() => setCollapsed(previous => {
                                const next = new Set(previous);
                                if (open) next.add(group);
                                else next.delete(group);
                                return next;
                            })}>
                                <ChevronDown size={16}/><Icon size={19}/>
                                <strong>{group}</strong>
                                <span>{members.length} {members.length === 1 ? 'station' : 'stations'}</span>
                                <span className="floor-free">{free} free</span>
                                {!!unavailable && <span className="floor-unavailable">{unavailable} unavailable</span>}
                            </button>
                        </h3>
                        {open && <div className="station-deck">
                            {members.map(station => {
                                const status = states.get(station.name);
                                const rate = hourlyRateFor(station);
                                const occupant = stationOccupancy.get(station.name);
                                const name = devices.get(station.name)?.display_name || station.displayName.toUpperCase();
                                return (
                                    <button type="button" key={station.name} className="station-card" data-state={status}
                                        aria-label={`Manage ${name}, ${status}`} aria-haspopup="dialog" onClick={() => setSelected(station.name)}>
                                        <StationDevice type={station.type}/>
                                        <strong>{name}</strong>
                                        <span className="station-state">{status}</span>
                                        {status === 'In use' && occupant && <span className="station-now">
                                            {station.type === 'PC' && devices.get(station.name)?.online === false && 'Offline · '}
                                            {occupant.customerName} {occupant.endTime && 'until ' + occupant.endTime}
                                        </span>}
                                        <span className="station-price">{rate != null ? '₹' + rate + '/hr' : 'Set rate'}</span>
                                    </button>
                                );
                            })}
                        </div>}
                    </section>
                );
            })}
            <div className="flex items-center gap-2 text-xs text-white/60">
                    <span className="truncate">
                        {filteredStations.length} of {totalStations} stations · {OPEN_HOURS_PER_DAY}h open a day
                    </span>
                    <span className="flex-1" />
                    <button
                        type="button"
                        onClick={exportStationsCsv}
                        className="whitespace-nowrap tracking-[0.14em] transition-colors hover:text-[#d8ff3c]"
                    >
                        <Download className="inline" size={14} /> Export CSV
                    </button>
            </div>
            {selectedStation && selectedWeek && (
                <dialog className={pc ? 'station-detail pc-drawer' : 'station-detail'} aria-labelledby="station-title"
                    ref={el => { if (el && !el.open) el.showModal(); }} onClose={() => setSelected(null)}>
                    <header>
                        <div><small>{pc ? 'BookMyGame / PC controls' : 'Station controls'}</small>
                            <h2 id="station-title">{selectedStation.displayName}{pc?.display_name && ` · ${pc.display_name}`}</h2></div>
                        <button type="button" aria-label="Close station controls" onClick={() => setSelected(null)}><X size={20}/></button>
                    </header>
                    {pc && currentCafe?.id ? <>
                        <PcManagePanel embedded customer={stationOccupancy.get(selectedStation.name)?.customerName}
                            key={pc.station_name} cafeId={currentCafe.id} pc={pc} busy={false}
                            onClose={() => setSelected(null)} onChanged={onPcChanged}/>
                        <h3 className="pc-settings">Floor settings</h3>
                    </> : <p>{states.get(selectedStation.name)} {stationOccupancy.get(selectedStation.name)?.customerName}</p>}
                    <div className="station-actions">
                        <button onClick={() => { setSelected(null); onEditPricing(selectedStation); }}>
                            <Pencil/>Hourly rate <b>{hourlyRateFor(selectedStation) != null ? '₹' + hourlyRateFor(selectedStation) : 'Set rate'}</b>
                        </button>
                        {onToggleMaintenance && <button onClick={() => { setSelected(null); onToggleMaintenance(selectedStation.name); }}>
                            <Wrench/>{maintenanceStations.has(selectedStation.name) ? 'Put back in service' : 'Mark for maintenance'}
                        </button>}
                        <button onClick={() => { setSelected(null); onTogglePower(selectedStation.name); }}>
                            <Power/>{pc ? (poweredOffStations.has(selectedStation.name) ? 'Enable on Floor' : 'Disable on Floor') : poweredOffStations.has(selectedStation.name) ? 'Switch on' : 'Switch off'}
                        </button>
                        {onSetupLock && <button onClick={() => { setSelected(null); onSetupLock(selectedStation); }}>
                            <LockKeyhole/>{selectedStation.type === 'PS5' ? 'Set up PS5 control' : 'Set up station lock'}
                        </button>}
                    </div>
                    <section>
                        <small>Last 7 days</small>
                        <p>Utilisation <b>{selectedWeek.util}%</b></p>
                        <progress value={Math.min(selectedWeek.util, 100)} max={100} aria-label="Utilisation"/>
                        <p>Played <b>{selectedWeek.hours.toFixed(1)}h</b></p>
                        <p>Revenue <b>₹{Math.round(selectedWeek.revenue).toLocaleString('en-IN')}</b></p>
                        <p>Per open hour <b>₹{Math.round(selectedWeek.perOpenHour)}</b></p>
                    </section>
                    <button className="station-remove" onClick={() => { setSelected(null); onDeleteStation(selectedStation); }}>
                        <Trash2 size={16}/>Remove station
                    </button>
                </dialog>
            )}
        </div>
    );
}
