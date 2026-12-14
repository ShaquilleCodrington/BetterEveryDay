// ======================================================
// personalMoney.ts
// ------------------------------------------------------
// 2026-12-14 (Shaq): your own budget, kept apart from the business.
// A business can be one person, and the first thing they do is set up
// their own budget: money on hand, money coming in, bills and budget
// lines. It lives with your notes and tasks (this device + your own
// snapshot), never in the shared business database, so nobody in a
// business or group ever sees it.
//
// It has the same shape as a business's money (BusinessData), so the
// Budget and Bills pages work on it unchanged. Its bills and money in
// show on your Calendar in their own colour (PERSONAL_COLOR by default),
// in Personal and Business mode, apart from the business's colour.
// ======================================================

import { useEffect, useState } from "react";
import type { BusinessData } from "./types";
import type { BusinessTier } from "./roles";

const KEY = "bettereveryday:personalMoney";
const EVENT = "bettereveryday:personalMoneyChange";

// 2026-12-14 (Shaq): the BetterEveryDay purple (the logo's #7040E8), not
// pink. A business's default colour is the lighter #b48cff, so the two
// still read apart; either can be changed with its colour picker.
export const PERSONAL_COLOR = "#7040e8";
// The first default, before Shaq's change. Saved budgets that still carry
// it move to the purple.
const OLD_PERSONAL_COLOR = "#ec82c5";

// You have full access to your own money.
export const PERSONAL_TIER: BusinessTier = {
    id: "personal",
    name: "You",
    rank: 1,
    access: { team: "edit", payroll: "edit", bills: "edit", budget: "edit", invoices: "edit" },
};

export function blankPersonalMoney(): BusinessData {
    return {
        id: "personal",
        name: "My budget",
        ownerUid: null,
        tiers: [PERSONAL_TIER],
        employees: [],
        bills: [],
        budget: [],
        income: [],
        color: PERSONAL_COLOR,
        solo: true,
        kind: "company",
        features: { payroll: false, bills: true, budget: true, invoices: false },
        updatedAt: new Date(0).toISOString(),
    };
}

export function loadPersonalMoney(): BusinessData | null {
    try {
        const raw = localStorage.getItem(KEY);
        if (!raw) return null;
        const data = { ...blankPersonalMoney(), ...(JSON.parse(raw) as BusinessData) };
        if (data.color?.toLowerCase() === OLD_PERSONAL_COLOR) data.color = PERSONAL_COLOR;
        return data;
    } catch {
        return null;
    }
}

// keepTime: from another device (the snapshot), so its own time stays.
export function savePersonalMoney(data: BusinessData, keepTime = false): void {
    const next = keepTime ? data : { ...data, updatedAt: new Date().toISOString() };
    try {
        localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
        // Storage full or off: it still works for this visit.
    }
    window.dispatchEvent(new Event(EVENT));
}

// Set up = there's something in it.
export function personalMoneySetUp(data: BusinessData | null): boolean {
    return !!data && (data.budget.length > 0 || (data.income ?? []).length > 0 || data.bills.length > 0 || !!data.cash);
}

export function usePersonalMoney() {
    const [data, setData] = useState<BusinessData>(() => loadPersonalMoney() ?? blankPersonalMoney());
    useEffect(() => {
        const onChange = () => setData(loadPersonalMoney() ?? blankPersonalMoney());
        window.addEventListener(EVENT, onChange);
        window.addEventListener("storage", onChange);
        return () => {
            window.removeEventListener(EVENT, onChange);
            window.removeEventListener("storage", onChange);
        };
    }, []);
    function update(change: (current: BusinessData) => BusinessData) {
        const next = change(loadPersonalMoney() ?? blankPersonalMoney());
        savePersonalMoney(next);
        setData(next);
    }
    return { personal: data, update };
}
