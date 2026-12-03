// The one place promo rules are checked and discounts are worked out.
// `subtotal` must always come from database prices, never from the browser.

export const MIN_CHARGE = 10;          // Stripe will not take a payment below roughly R10, so a discount never goes lower than this
export const normaliseCode = (c) => String(c ?? "").trim().toUpperCase().replace(/[^A-Z0-9_-]/g,"");

const money = (n) => Math.round(n * 100) / 100;
const rand = (n) => `R${Number(n).toLocaleString("en-ZA")}`;

// short text such as "10% off" or "R100 off"
export const promoSummary = (p) => p.type === "percent" ? `${p.value}% off` : `${rand(p.value)} off`;

// the conditions in words, e.g. "Stays of 7+ nights, bookings of R1 500 or more"
export const promoConditions = (p) => {
    const parts = [];
    if (p.minNights > 0) parts.push(`stays of ${p.minNights}+ nights`);
    if (p.minAmount > 0) parts.push(`bookings of ${rand(p.minAmount)} or more`);
    return parts.length ? parts.join(", ") : "";
};

// returns {ok:false,message} or {ok:true,discount,total}
export const evaluatePromo = (promo, { subtotal, nights }) => {
    if (!promo || !promo.active) return { ok:false, message:"That promo code is not valid" };
    const now = new Date();
    if (promo.startsAt && now < promo.startsAt) return { ok:false, message:`${promo.code} is not active yet` };
    if (promo.expiresAt && now > promo.expiresAt) return { ok:false, message:`${promo.code} has expired` };
    if (promo.maxUses > 0 && promo.usedCount >= promo.maxUses) return { ok:false, message:`${promo.code} has been fully redeemed` };
    if (promo.minNights > 0 && nights < promo.minNights) return { ok:false, message:`${promo.code} needs a stay of ${promo.minNights} nights or more` };
    if (promo.minAmount > 0 && subtotal < promo.minAmount) return { ok:false, message:`${promo.code} needs a booking of ${rand(promo.minAmount)} or more` };

    const raw = promo.type === "percent" ? subtotal * promo.value / 100 : promo.value;
    const discount = money(Math.min(raw, Math.max(0, subtotal - MIN_CHARGE)));
    if (discount <= 0) return { ok:false, message:`${promo.code} does not reduce this booking` };
    return { ok:true, discount, total: money(subtotal - discount) };
};
