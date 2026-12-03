// Date and layout helpers for the bookings calendar.
//
// Stay dates are stored as UTC midnight (see formatStayDate), so everything here works in
// whole "day numbers" (days since 1970-01-01, UTC). That keeps every night on the right
// square whatever time zone the admin's browser is in.

const DAY_MS = 24 * 60 * 60 * 1000;

export const toDay = (value) => {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? NaN : Math.floor(time / DAY_MS);
};

export const fromDay = (day) => new Date(day * DAY_MS);

// today's date on the admin's own calendar, as a day number
export const todayDay = (now = new Date()) =>
  Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY_MS);

export const dayKey = (day) => fromDay(day).toISOString().slice(0, 10);

// Monday = 0 ... Sunday = 6
export const weekdayIndex = (day) => (fromDay(day).getUTCDay() + 6) % 7;

export const monthOfDay = (day) => {
  const date = fromDay(day);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
};

export const addMonths = ({ year, month }, delta) => {
  const total = year * 12 + month + delta;
  return { year: Math.floor(total / 12), month: ((total % 12) + 12) % 12 };
};

// Monday-first month grid: whole weeks, with the days of the neighbouring months filling the gaps
export const buildMonth = ({ year, month }) => {
  const first = Math.floor(Date.UTC(year, month, 1) / DAY_MS);
  const length = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const last = first + length - 1;
  const gridStart = first - weekdayIndex(first);
  const weekCount = Math.ceil((weekdayIndex(first) + length) / 7);
  const weeks = Array.from({ length: weekCount }, (_, w) => {
    const start = gridStart + w * 7;
    return { start, days: Array.from({ length: 7 }, (_, d) => start + d) };
  });
  return { year, month, first, last, length, weeks };
};

// A booking from the API -> whole days. The guest sleeps the nights checkIn .. checkOut - 1
// and leaves on the morning of checkOut, which is the same rule the server uses for availability.
export const normaliseBooking = (raw) => {
  const checkIn = toDay(raw?.checkIn);
  const checkOut = toDay(raw?.checkOut);
  if (Number.isNaN(checkIn) || Number.isNaN(checkOut) || checkOut <= checkIn) return null;
  const guest = raw.guest || {};
  return {
    id: String(raw._id),
    raw,
    status: raw.status || "Confirmed",
    checkIn,
    checkOut,
    nights: checkOut - checkIn,
    items: (Array.isArray(raw.items) ? raw.items : []).map((item) => ({
      roomId: String(item.roomId ?? ""),
      name: item.name || "Room",
      location: item.location || "",
      quantity: Number(item.quantity) || 0,
    })),
    guest,
    guestName: `${guest.firstName || ""} ${guest.lastName || ""}`.trim() || "Guest",
    lastName: (guest.lastName || guest.firstName || "Guest").trim(),
  };
};

export const occupies = (booking, day) => booking.checkIn <= day && booking.checkOut > day;

// "Deluxe King ×2" / "Deluxe King +1 more"
export const roomSummary = (booking) => {
  const [first, ...rest] = booking.items;
  if (!first) return "";
  const head = first.quantity > 1 ? `${first.name} ×${first.quantity}` : first.name;
  return rest.length ? `${head} +${rest.length}` : head;
};

// Puts the bookings that touch one week onto lanes so bars never overlap.
// col/span are 0-based columns inside the week (0 = Monday).
export const layoutWeek = (bookings, weekStart) => {
  const weekEnd = weekStart + 7;
  const inWeek = bookings
    .filter((b) => b.checkIn < weekEnd && b.checkOut > weekStart)
    .sort((a, b) => a.checkIn - b.checkIn || b.checkOut - a.checkOut || a.id.localeCompare(b.id));

  const laneEnds = [];
  const segments = inWeek.map((booking) => {
    const col = Math.max(booking.checkIn, weekStart) - weekStart;
    const end = Math.min(booking.checkOut, weekEnd) - weekStart; // exclusive
    let lane = laneEnds.findIndex((laneEnd) => laneEnd <= col);
    if (lane === -1) {
      lane = laneEnds.length;
      laneEnds.push(end);
    } else {
      laneEnds[lane] = end;
    }
    return {
      booking,
      col,
      span: end - col,
      lane,
      fromLeft: booking.checkIn < weekStart,
      toRight: booking.checkOut > weekEnd,
    };
  });
  return { segments, lanes: laneEnds.length };
};

// how many rooms of one type are taken on one night
export const roomsTakenOn = (bookings, roomId, day) =>
  bookings.reduce((sum, booking) => {
    if (!occupies(booking, day)) return sum;
    return sum + booking.items.filter((item) => item.roomId === roomId).reduce((s, item) => s + item.quantity, 0);
  }, 0);

// arrivals, guests staying on and departures for one day
export const dayActivity = (bookings, day) => ({
  arriving: bookings.filter((b) => b.checkIn === day),
  staying: bookings.filter((b) => b.checkIn < day && b.checkOut > day),
  departing: bookings.filter((b) => b.checkOut === day),
});
