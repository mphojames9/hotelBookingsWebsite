import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './Calendar.css';
import { Link } from 'react-router-dom';
import api, { errorMessage } from '../../api';
import { toast } from 'react-toastify';
import ViewSwitch from '../../components/ViewSwitch/ViewSwitch';
import {
  ArrowRightIcon, CalendarIcon, ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon,
  CloseIcon, MailIcon, PhoneIcon, UsersIcon,
} from '../../components/Icons';
import { formatRand, formatStayDate } from '../../utils/format';
import {
  addMonths, buildMonth, dayActivity, fromDay, layoutWeek, monthOfDay, normaliseBooking,
  roomsTakenOn, roomSummary, todayDay, weekdayIndex,
} from '../../utils/calendar';

const STATUSES = ["Confirmed", "Checked in", "Checked out", "Cancelled"];
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const WIDE_QUERY = "(min-width: 1280px)";

const monthLabel = ({ year, month }) =>
  new Date(Date.UTC(year, month, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

const dayLong = (day) =>
  fromDay(day).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const Calendar = () => {

  const [bookings,setBookings] = useState([]);
  const [rooms,setRooms] = useState([]);
  const [loading,setLoading] = useState(true);
  const [cursor,setCursor] = useState(()=>monthOfDay(todayDay()));
  const [view,setView] = useState("month"); // "month" | "rooms"
  const [hotel,setHotel] = useState("All");
  const [showCancelled,setShowCancelled] = useState(false);
  // null | {kind:"day",day} | {kind:"cell",day,roomId} | {kind:"booking",id}
  const [selection,setSelection] = useState(null);
  const trigger = useRef(null);
  const closeButton = useRef(null);

  useEffect(()=>{
    let cancelled = false;
    const load = async () => {
      const [bookingResult,roomResult] = await Promise.allSettled([
        api.get("/api/booking/list"),
        api.get("/api/room/list"),
      ]);
      if (cancelled) return;

      if (bookingResult.status === "fulfilled" && bookingResult.value.data.success) {
        setBookings(bookingResult.value.data.data.map(normaliseBooking).filter(Boolean));
      } else {
        toast.error(bookingResult.status === "rejected"
          ? errorMessage(bookingResult.reason,"Could not load bookings")
          : bookingResult.value.data.message);
      }

      if (roomResult.status === "fulfilled" && roomResult.value.data.success) {
        setRooms(roomResult.value.data.data);
      } else {
        toast.error("Could not load rooms, so room totals are missing");
      }
      setLoading(false);
    };
    load();
    return ()=>{ cancelled = true; };
  },[])

  const month = useMemo(()=>buildMonth(cursor),[cursor]);
  const today = todayDay();

  const roomById = useMemo(()=>new Map(rooms.map((room)=>[String(room._id),room])),[rooms]);
  const hotels = useMemo(()=>[...new Set(rooms.map((room)=>room.location).filter(Boolean))].sort(),[rooms]);

  const visibleRooms = useMemo(()=>(
    rooms
      .filter((room)=>hotel === "All" || room.location === hotel)
      .sort((a,b)=>(a.location || "").localeCompare(b.location || "") || a.name.localeCompare(b.name))
  ),[rooms,hotel]);

  const itemHotel = useCallback((item)=>roomById.get(item.roomId)?.location || item.location,[roomById]);

  // every booking that passes the hotel and "show cancelled" filters
  const shown = useMemo(()=>bookings.filter((booking)=>{
    if (!showCancelled && booking.status === "Cancelled") return false;
    return hotel === "All" || booking.items.some((item)=>itemHotel(item) === hotel);
  }),[bookings,hotel,showCancelled,itemHotel]);

  // what actually takes a room: cancelled stays never count
  const active = useMemo(()=>shown.filter((booking)=>booking.status !== "Cancelled"),[shown]);

  const stats = useMemo(()=>{
    const inMonth = active.filter((b)=>b.checkIn <= month.last && b.checkOut > month.first);
    const arrivals = active.filter((b)=>b.checkIn >= month.first && b.checkIn <= month.last).length;

    const totalRooms = visibleRooms.reduce((sum,room)=>sum + (Number(room.totalRooms) || 0),0);
    let nights = 0;
    visibleRooms.forEach((room)=>{
      for (let day = month.first; day <= month.last; day++) nights += roomsTakenOn(active,String(room._id),day);
    });
    const occupancy = totalRooms > 0 ? Math.min(100,Math.round(nights / (totalRooms * month.length) * 100)) : null;
    return { stays: inMonth.length, arrivals, occupancy };
  },[active,month,visibleRooms]);

  // ---------- selection ----------
  const open = (next,event) => {
    trigger.current = event?.currentTarget || null;
    setSelection(next);
  }
  const close = useCallback(()=>{
    setSelection(null);
    if (!window.matchMedia(WIDE_QUERY).matches) trigger.current?.focus?.();
  },[]);

  useEffect(()=>{
    if (!selection) return;
    const onKey = (event)=>{ if (event.key === "Escape") close(); };
    window.addEventListener("keydown",onKey);
    // on small screens the panel is a sheet over the page, so move focus into it
    if (!window.matchMedia(WIDE_QUERY).matches) closeButton.current?.focus();
    return ()=>window.removeEventListener("keydown",onKey);
  },[selection,close]);

  const goTo = (next) => { setCursor(next); setSelection(null); };
  const changeView = (next) => { setView(next); setSelection(null); };

  const panel = useMemo(()=>{
    if (!selection) return null;

    if (selection.kind === "booking") {
      const booking = bookings.find((b)=>b.id === selection.id);
      return booking ? { title:"Booking", subtitle:`${booking.guestName} · ${plural(booking.nights,"night")}`, sections:[{ label:null, list:[booking] }] } : null;
    }

    const room = selection.kind === "cell" ? roomById.get(selection.roomId) : null;
    const touchesRoom = (b) => !room || b.items.some((item)=>item.roomId === String(room._id));
    const pool = shown.filter(touchesRoom);
    const { arriving, staying, departing } = dayActivity(pool,selection.day);
    const sections = [
      { label:"Arriving", list:arriving },
      { label:"Staying", list:staying },
      { label:"Departing", list:departing },
    ].filter((section)=>section.list.length > 0);

    const parts = [];
    if (arriving.length) parts.push(plural(arriving.length,"arrival"));
    if (departing.length) parts.push(plural(departing.length,"departure"));
    if (staying.length) parts.push(`${staying.length} staying`);
    return {
      title: dayLong(selection.day),
      subtitle: [room?.name,parts.join(" · ") || "Nothing booked"].filter(Boolean).join(" · "),
      focusRoom: room ? String(room._id) : null,
      sections,
    };
  },[selection,bookings,shown,roomById]);

  const hasBookingSelected = selection?.kind === "booking";

  // ---------- month view ----------
  const renderMonth = () => (
    <div className={`cal-month${hasBookingSelected ? " has-selection" : ""}`}>
      <div className="cal-dow" aria-hidden="true">
        {WEEKDAYS.map((name)=><span key={name}>{name}</span>)}
      </div>

      {month.weeks.map((week)=>{
        const { segments, lanes } = layoutWeek(shown,week.start);
        return (
          <div key={week.start} className="cal-week" style={{'--lanes':lanes}}>
            <div className="cal-days">
              {week.days.map((day)=>{
                const { arriving, departing, staying } = dayActivity(active,day);
                const date = fromDay(day);
                const outside = day < month.first || day > month.last;
                const isSelected = selection && selection.kind !== "booking" && selection.day === day && !selection.roomId;
                const label = `${dayLong(day)}: ${plural(arriving.length,"arrival")}, ${plural(departing.length,"departure")}, ${staying.length} staying`;
                return (
                  <button
                    key={day}
                    type="button"
                    className={`cal-day${outside ? " is-outside" : ""}${day === today ? " is-today" : ""}${isSelected ? " is-selected" : ""}`}
                    aria-label={label}
                    aria-pressed={isSelected || false}
                    onClick={(event)=>open({kind:"day",day},event)}
                  >
                    <span className="cal-num">{date.getUTCDate()}</span>
                    {(arriving.length > 0 || departing.length > 0) &&
                      <span className="cal-flow" aria-hidden="true">
                        {arriving.length > 0 && <span className="cal-in" title={plural(arriving.length,"arrival")}><span className="lbl">In </span>{arriving.length}</span>}
                        {departing.length > 0 && <span className="cal-out" title={plural(departing.length,"departure")}><span className="lbl">Out </span>{departing.length}</span>}
                      </span>
                    }
                  </button>
                );
              })}
            </div>

            <div className="cal-bars">
              {segments.map(({ booking, col, span, lane, fromLeft, toRight })=>(
                <button
                  key={booking.id}
                  type="button"
                  className={`cal-bar${selection?.kind === "booking" && selection.id === booking.id ? " is-selected" : ""}`}
                  data-status={booking.status}
                  style={{
                    gridColumn:`${col + 1} / span ${span}`,
                    gridRow:lane + 1,
                    '--l':fromLeft ? "7px" : "0px",
                    '--r':toRight ? "7px" : "0px",
                  }}
                  title={`${booking.guestName} · ${booking.status}`}
                  aria-label={`${booking.guestName}, ${roomSummary(booking)}, ${formatStayDate(booking.raw.checkIn)} to ${formatStayDate(booking.raw.checkOut)}, ${booking.status}`}
                  onClick={(event)=>open({kind:"booking",id:booking.id},event)}
                >
                  <b>{booking.lastName}</b>
                  <span>{roomSummary(booking)}</span>
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );

  // ---------- by-room view ----------
  const monthDays = useMemo(()=>Array.from({length:month.length},(_,i)=>month.first + i),[month]);

  const renderRooms = () => {
    if (visibleRooms.length === 0) {
      return (
        <div className="empty">
          <span className="empty-icon"><CalendarIcon size={30} /></span>
          <h3>No rooms to show</h3>
          <p>{rooms.length === 0 ? "Add rooms first and they will appear here with their bookings." : "No rooms are set up for that hotel."}</p>
        </div>
      );
    }
    return (
      <div className="rm-scroll">
        <div className="rm-grid" style={{'--days':month.length}}>
          <div className="rm-row rm-head">
            <div className="rm-label">Room</div>
            {monthDays.map((day)=>{
              const wd = weekdayIndex(day);
              return (
                <div key={day} className={`rm-day${wd >= 5 ? " is-weekend" : ""}${day === today ? " is-today" : ""}`}>
                  <small>{WEEKDAYS[wd][0]}</small>
                  <span>{fromDay(day).getUTCDate()}</span>
                </div>
              );
            })}
          </div>

          {visibleRooms.map((room)=>{
            const roomId = String(room._id);
            const total = Number(room.totalRooms) || 1;
            return (
              <div key={roomId} className="rm-row">
                <div className="rm-label">
                  <strong>{room.name}</strong>
                  <small>{[room.location,plural(total,"room")].filter(Boolean).join(" · ")}</small>
                </div>
                {monthDays.map((day)=>{
                  const taken = roomsTakenOn(active,roomId,day);
                  const level = taken === 0 ? 0 : taken > total ? "over" : Math.ceil(4 * taken / total);
                  const wd = weekdayIndex(day);
                  const isSelected = selection?.kind === "cell" && selection.day === day && selection.roomId === roomId;
                  return (
                    <button
                      key={day}
                      type="button"
                      className={`rm-cell${wd >= 5 ? " is-weekend" : ""}${day === today ? " is-today" : ""}${isSelected ? " is-selected" : ""}`}
                      data-level={level}
                      aria-label={`${room.name}, ${dayLong(day)}: ${taken} of ${plural(total,"room")} booked`}
                      aria-pressed={isSelected}
                      onClick={(event)=>open({kind:"cell",day,roomId},event)}
                    >
                      {taken > 0 ? taken : ""}
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const isCurrentMonth = cursor.year === monthOfDay(today).year && cursor.month === monthOfDay(today).month;

  return (
    <div className='cal'>

      <div className="page-head">
        <div>
          <h1>Bookings</h1>
          <p>
            {loading
              ? "Loading the calendar..."
              : bookings.length === 0
                ? "No paid bookings yet. They appear here as soon as a guest has paid."
                : `See who is arriving, staying and leaving, ${hotel === "All" ? "across every hotel" : `at ${hotel}`}`}
          </p>
        </div>
        <ViewSwitch />
      </div>

      <div className="cal-stats">
        <div className="card cal-stat">
          <small>Stays</small>
          <strong>{loading ? "–" : stats.stays}</strong>
        </div>
        <div className="card cal-stat">
          <small>Arrivals</small>
          <strong>{loading ? "–" : stats.arrivals}</strong>
        </div>
        <div className="card cal-stat">
          <small>Occupancy</small>
          <strong>{loading || stats.occupancy === null ? "–" : `${stats.occupancy}%`}</strong>
        </div>
      </div>

      <div className="cal-toolbar">
        <div className="cal-nav" role="group" aria-label="Choose month">
          <button type="button" className="cal-step" onClick={()=>goTo(addMonths(cursor,-1))} aria-label="Previous month"><ChevronLeftIcon size={20} /></button>
          <h2 aria-live="polite">{monthLabel(cursor)}</h2>
          <button type="button" className="cal-step" onClick={()=>goTo(addMonths(cursor,1))} aria-label="Next month"><ChevronRightIcon size={20} /></button>
          <button type="button" className="cal-today" onClick={()=>goTo(monthOfDay(today))} disabled={isCurrentMonth}>Today</button>
        </div>

        <div className="cal-controls">
          <div className="view-switch" role="tablist" aria-label="Calendar layout">
            <button type="button" role="tab" aria-selected={view === "month"} onClick={()=>changeView("month")}>Month</button>
            <button type="button" role="tab" aria-selected={view === "rooms"} onClick={()=>changeView("rooms")}>By room</button>
          </div>

          {hotels.length > 0 &&
            <div className="cal-select">
              <select aria-label="Hotel" value={hotel} onChange={(event)=>{ setHotel(event.target.value); setSelection(null); }}>
                <option value="All">All hotels</option>
                {hotels.map((name)=><option key={name} value={name}>{name}</option>)}
              </select>
              <ChevronDownIcon size={16} />
            </div>
          }

          <label className="cal-check">
            <input type="checkbox" checked={showCancelled} onChange={(event)=>setShowCancelled(event.target.checked)} />
            <span>Show cancelled</span>
          </label>
        </div>
      </div>

      <div className="cal-layout">
        <div className="cal-main">
          <div className="card cal-card">
            {loading
              ? <div className="skeleton cal-skeleton" aria-hidden="true" />
              : view === "month" ? renderMonth() : renderRooms()}
          </div>

          {view === "month"
            ? (
              <ul className="cal-legend" aria-label="Legend">
                {STATUSES.map((status)=>(
                  <li key={status}><span className="swatch" data-status={status} />{status}</li>
                ))}
                <li><span className="chip cal-in">In</span>arrivals</li>
                <li><span className="chip cal-out">Out</span>departures</li>
              </ul>
            ) : (
              <ul className="cal-legend" aria-label="Legend">
                <li>Rooms booked that night:</li>
                {[1,2,3,4].map((level)=>(
                  <li key={level}><span className="swatch rm-swatch" data-level={level} />{["a few","some","most","all"][level - 1]}</li>
                ))}
              </ul>
            )
          }
        </div>

        <aside className={`cal-aside${selection ? " is-open" : ""}`}>
          <button type="button" className="cal-backdrop" aria-label="Close details" tabIndex={-1} onClick={close} />
          <section className="card cal-panel" aria-label="Details">
            {!panel &&
              <div className="cal-panel-empty">
                <span className="empty-icon"><CalendarIcon size={28} /></span>
                <h3>Pick a day</h3>
                <p>Select a day, a room night or a booking to see who is arriving, staying and leaving.</p>
              </div>
            }

            {panel &&
              <>
                <header className="cal-panel-head">
                  <div>
                    <h3>{panel.title}</h3>
                    <p>{panel.subtitle}</p>
                  </div>
                  <button type="button" ref={closeButton} className="cal-close" onClick={close} aria-label="Close details"><CloseIcon size={20} /></button>
                </header>

                {panel.sections.length === 0 &&
                  <p className="cal-panel-none">No guests arriving, staying or leaving{panel.focusRoom ? " in this room" : ""} on this day.</p>
                }

                {panel.sections.map((section)=>(
                  <div key={section.label || "one"} className="cal-section">
                    {section.label && <h4>{section.label} <span>{section.list.length}</span></h4>}
                    <ul>
                      {section.list.map((booking)=>(
                        <li key={booking.id} className="cal-booking" data-status={booking.status}>
                          <div className="cal-booking-top">
                            <strong>{booking.guestName}</strong>
                            <span className="cal-pill" data-status={booking.status}>{booking.status}</span>
                          </div>
                          <div className="cal-booking-dates">
                            {formatStayDate(booking.raw.checkIn)}
                            <ArrowRightIcon size={14} />
                            {formatStayDate(booking.raw.checkOut)}
                            <span>{plural(booking.nights,"night")}</span>
                          </div>
                          <ul className="cal-booking-rooms">
                            {booking.items.map((item,i)=>(
                              <li key={i} className={panel.focusRoom && item.roomId === panel.focusRoom ? "is-focus" : ""}>
                                <span>{item.quantity} ×</span> {item.name}{item.location ? ` · ${item.location}` : ""}
                              </li>
                            ))}
                          </ul>
                          <div className="cal-booking-meta">
                            <span><UsersIcon size={15} />{plural(Number(booking.raw.guests) || 0,"guest")}</span>
                            <span>{formatRand(booking.raw.amount)}</span>
                          </div>
                          <div className="cal-booking-contact">
                            {booking.guest.email && <a href={`mailto:${booking.guest.email}`}><MailIcon size={15} />{booking.guest.email}</a>}
                            {booking.guest.phone && <a href={`tel:${booking.guest.phone}`}><PhoneIcon size={15} />{booking.guest.phone}</a>}
                          </div>
                          {booking.guest.requests && <p className="cal-booking-request"><strong>Request:</strong> {booking.guest.requests}</p>}
                          <Link className="cal-booking-link" to={`/bookings?status=${encodeURIComponent(booking.status)}`}>
                            Manage in Bookings <ArrowRightIcon size={14} />
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </>
            }
          </section>
        </aside>
      </div>

    </div>
  );
}

export default Calendar;
