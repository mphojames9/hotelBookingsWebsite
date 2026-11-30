import React, { useContext, useEffect, useMemo, useRef, useState } from 'react';
import './Home.css';
import { useLocation, Link } from 'react-router-dom';
import { StoreContext, toISO, addDaysISO } from '../../context/StoreContext';
import { formatPrice } from '../../utils/format';
import { openProduct } from '../../components/ProductSheet/ProductSheet';
import { RatingBadge } from '../../components/Stars/Stars';
import { ArrowRightIcon, BedIcon, PinIcon, StarIcon } from '../../components/Icons';
import { CountUp, ScrollMarquee } from '../../components/Motion/Motion';
import RoomRow from '../../components/RoomRow/RoomRow';
import { Carousel, Faq, SectionHead, SiteIcon } from '../../components/Editorial/Editorial';
import { FAQS, IMG, LOCATIONS } from '../../data/site';

// splits a phrase into words that animate in one after another
const Words = ({ text, start = 0 }) => text.split(' ').map((word, i, all) => (
  <React.Fragment key={word + i}>
    <span className="hx-w" style={{ '--i': start + i }}>{word}</span>{i < all.length - 1 ? ' ' : null}
  </React.Fragment>
));

const SLIDES = [
  { src: IMG.heroLiving, alt: 'Junior suite living area' },
  { src: IMG.heroTwin, alt: 'Twin room with a city view' },
  { src: IMG.heroRooms, alt: 'Executive room' },
  { src: IMG.bedroomBench, alt: 'King room with a velvet bench' },
];

const fmtDay = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-ZA', { day: 'numeric', month: 'short', year: 'numeric' });
const fmtWeekday = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-ZA', { weekday: 'long' });
const scrollToId = (id) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });

/* ---------- search card (destination, dates, guests) ---------- */
const SearchBar = ({ query, setQuery, onSearch }) => {
  const { stay, setStay } = useContext(StoreContext);
  const today = toISO(new Date());
  const pick = (e) => e.currentTarget.showPicker?.();
  return (
    <form className="sx" id="find" role="search" aria-label="Find a room" onSubmit={(e) => { e.preventDefault(); onSearch(); }}>
      <label className="sx-box sx-dest">
        <span className="sx-label">Looking for</span>
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Sea view, suite, family room…" aria-label="Search rooms" />
      </label>
      <div className="sx-box sx-date">
        <span className="sx-label">Check-in</span>
        <span className="sx-main">{fmtDay(stay.checkIn)}</span>
        <input type="date" aria-label="Check-in" min={today} value={stay.checkIn} onClick={pick} onChange={(e) => e.target.value && setStay({ checkIn: e.target.value })} />
      </div>
      <div className="sx-box sx-date">
        <span className="sx-label">Check-out</span>
        <span className="sx-main">{fmtDay(stay.checkOut)}</span>
        <input type="date" aria-label="Check-out" min={addDaysISO(stay.checkIn, 1)} value={stay.checkOut} onClick={pick} onChange={(e) => e.target.value && setStay({ checkOut: e.target.value })} />
      </div>
      <div className="sx-box sx-guests">
        <span className="sx-label">Guests</span>
        <div className="sx-step">
          <button type="button" aria-label="Fewer guests" onClick={() => setStay({ guests: Math.max(1, stay.guests - 1) })}>&minus;</button>
          <b>{stay.guests}</b>
          <button type="button" aria-label="More guests" onClick={() => setStay({ guests: Math.min(20, stay.guests + 1) })}>+</button>
        </div>
      </div>
      <button type="submit" className="sx-go">Check availability</button>
    </form>
  );
};

/* ---------- room card with the photo on top and the text underneath ---------- */
const Tile = ({ room, url, rating }) => (
  <button type="button" className="tile" onClick={() => openProduct(room._id)} aria-label={`View ${room.name}`}>
    <span className="tile-img"><img src={url + '/images/' + room.image} alt="" loading="lazy" /></span>
    <span className="tile-body">
      <small>{room.category} &middot; Sleeps {room.maxGuests || 2}</small>
      <strong>{room.name}</strong>
      <RatingBadge rating={rating} />
      <em>{formatPrice(room.price)} <span>/ night</span></em>
    </span>
  </button>
);

/* ---------- horizontal row with arrows ---------- */
const Row = ({ rooms, url, ratings }) => {
  const ref = useRef(null);
  const by = (dir) => { const el = ref.current; el?.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: 'smooth' }); };
  return (
    <div className="row-wrap">
      <div className="row" ref={ref}>{rooms.map((room) => <Tile key={room._id} room={room} url={url} rating={ratings[room._id]} />)}</div>
      {rooms.length > 4 && <div className="row-btns">
        <button type="button" aria-label="Scroll left" onClick={() => by(-1)}>&larr;</button>
        <button type="button" aria-label="Scroll right" onClick={() => by(1)}>&rarr;</button>
      </div>}
    </div>
  );
};

/* ---------- listing card with select / stepper ---------- */

const Home = () => {
  const { food_list: rooms, ready, url, cartItems, getTotalCartAmount, nights, stay, ratings, hotelRating } = useContext(StoreContext);
  const { state } = useLocation();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [place, setPlace] = useState('All');       // hotel filter: All | Sandton | Sea Point | Umhlanga
  const [smart, setSmart] = useState(null);
  const [extra, setExtra] = useState(null); // filter from the header menu: {label, categories, minPrice, maxPrice, minGuests}
  const [slide, setSlide] = useState(0);
  const [barClosed, setBarClosed] = useState(null); // the number of rooms picked when the guest closed the bar
  useEffect(() => { const t = setInterval(() => setSlide((s) => (s + 1) % SLIDES.length), 6000); return () => clearInterval(t); }, []);

  // Spotlight and the nav ask the home page to scroll, filter or reveal a room
  useEffect(() => {
    if (!state) return;
    setExtra(state.filter || null);
    setPlace(state.location || 'All');
    if (state.filter) { setSmart(null); setCategory('All'); }
    if (state.category) { setSmart(null); setCategory(state.category); }
    if (state.smart) { setSmart(state.smart); setCategory('All'); }
    if (state.reveal) { setSmart(null); setCategory('All'); setQuery(''); }
    const target = state.scrollTo || (state.reveal ? `product-${state.reveal.id}` : null);
    if (target) setTimeout(() => scrollToId(target), 120);
  }, [state]);

  const types = useMemo(() => {
    const counts = {};
    rooms.forEach((r) => { counts[r.category] = (counts[r.category] || 0) + 1; });
    return Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  }, [rooms]);

  const q = query.trim().toLowerCase();
  const order = smart ? new Map(smart.ids.map((id, i) => [id, i])) : null;
  let visible = rooms.filter((r) =>
    (category === 'All' || r.category === category) &&
    (place === 'All' || r.location === place) &&
    (!extra || ((!extra.categories || extra.categories.includes(r.category)) && (extra.minPrice == null || r.price >= extra.minPrice) && (extra.maxPrice == null || r.price <= extra.maxPrice) && (extra.minGuests == null || (r.maxGuests || 2) >= extra.minGuests))) &&
    (!q || [r.name, r.description, r.category].some((t) => t?.toLowerCase().includes(q))) &&
    (!order || order.has(r._id)));
  if (order) visible = [...visible].sort((a, b) => order.get(a._id) - order.get(b._id));

  // guest favourites: best rated first (rooms without reviews follow)
  const featured = useMemo(() => [...rooms].sort((a, b) => (ratings[b._id]?.average || 0) - (ratings[a._id]?.average || 0) || (ratings[b._id]?.count || 0) - (ratings[a._id]?.count || 0)).slice(0, 8), [rooms, ratings]);
  const overall = hotelRating();

  const hero = SLIDES[slide % SLIDES.length];
  const picked = rooms.reduce((sum, r) => sum + (cartItems[r._id] || 0), 0);
  // the floating bar can be closed; it comes back when the selection changes
  useEffect(() => { setBarClosed((closedAt) => (closedAt !== null && closedAt !== picked ? null : closedAt)); }, [picked]);
  const viewAll = (name) => { setSmart(null); setExtra(null); setCategory(name); setTimeout(() => scrollToId('listings'), 50); };
  const search = () => { setSmart(null); setCategory('All'); scrollToId('listings'); };

  const typeTiles = types.slice(0, 6).map((t) => ({ name: t, rooms: rooms.filter((r) => r.category === t) }));
  const sideA = SLIDES[(slide + 1) % SLIDES.length], sideB = SLIDES[(slide + 2) % SLIDES.length];

  return (
    <div className="ps">
      <section className="hx" aria-label="Find your stay">
        <div className="hx-copy">
          <p className="hx-kicker"><StarIcon className="k-star" aria-hidden="true" /><b>Welcome to PrimeStay</b><i className="k-spark" aria-hidden="true" /></p>
          <h1 aria-label="Stay somewhere you will talk about.">
            <span className="hx-top" aria-hidden="true"><Words text="Stay somewhere" /></span>
            <em aria-hidden="true"><Words text="you will talk about." start={2} /></em>
          </h1>
          <p className="hx-lead">
            <span className="lead-full">Handpicked rooms, honest prices and instant confirmation. Pick your dates and see exactly what is free.</span>
            <span className="lead-short">Handpicked rooms. Honest prices. Instant confirmation.</span>
          </p>
          <SearchBar query={query} setQuery={setQuery} onSearch={search} />
          <ul className="hx-proof">
            {overall ? <li><b><CountUp to={overall.average} decimals={1} /></b> from {overall.count} {overall.count === 1 ? 'review' : 'reviews'}</li> : <li><b>New</b> be our first review</li>}
            <li><b><CountUp to={rooms.length || 15} /></b> rooms to choose from</li>
            <li><b>0</b> booking fees</li>
          </ul>
        </div>
        <div className="hx-art" aria-hidden="false">
          <img key={slide} className="hx-main" src={hero.src} alt={hero.alt} />
          <button type="button" className="hx-side a" aria-label="Show next photo" onClick={() => setSlide((s) => (s + 1) % SLIDES.length)}><img src={sideA.src} alt="" /></button>
          <button type="button" className="hx-side b" aria-label="Show another photo" onClick={() => setSlide((s) => (s + 2) % SLIDES.length)}><img src={sideB.src} alt="" /></button>
          <span className="hx-badge"><b>Instant</b> confirmation</span>
          <div className="hx-dots" role="tablist" aria-label="Hotel photos">
            {SLIDES.map((sl, i) => <button key={sl.src} type="button" role="tab" aria-selected={i === slide % SLIDES.length} aria-label={sl.alt} className={i === slide % SLIDES.length ? 'on' : ''} onClick={() => setSlide(i)} />)}
          </div>
        </div>
      </section>

      <section className="trust" aria-label="Why guests book with us">
        <ul>
          <li><strong>Free cancellation</strong><span>Up to 48 hours before arrival</span></li>
          <li><strong>Instant confirmation</strong><span>Your room is held the moment you pay</span></li>
          <li><strong>Secure payment</strong><span>Card payments handled by Stripe</span></li>
          <li><strong>Real availability</strong><span>Only rooms that are actually free</span></li>
        </ul>
      </section>

      {!ready && <p className="ps-loading">Loading rooms&hellip;</p>}
      {ready && rooms.length === 0 && <p className="ps-loading">No rooms are listed yet. Check back soon.</p>}

      {typeTiles.length > 0 && (
        <section className="sec" id="types" aria-labelledby="types-h">
          <header className="sec-head"><div><p className="eyebrow">Room types</p><h2 id="types-h">Find your kind of stay</h2></div></header>
          <div className="types">
            {typeTiles.map(({ name, rooms: rs }) => (
              <button type="button" key={name} className="type" onClick={() => viewAll(name)}>
                <span className="type-img"><img src={url + '/images/' + rs[0].image} alt="" loading="lazy" /></span>
                <span className="type-body"><strong>{name}</strong><small>From {formatPrice(Math.min(...rs.map((r) => r.price)))}<ArrowRightIcon aria-hidden="true" /></small></span>
              </button>
            ))}
          </div>
        </section>
      )}

      {rooms.length > 0 && (
        <section className="sec" id="featured" aria-labelledby="feat-h">
          <header className="sec-head"><div><p className="eyebrow">Featured</p><h2 id="feat-h">Guest favourites</h2></div>
            <button type="button" className="link-btn" onClick={() => viewAll('All')}><span className="lb-long">View all rooms</span><span className="lb-short">All rooms</span><ArrowRightIcon aria-hidden="true" /></button></header>
          <Row rooms={featured} url={url} ratings={ratings} />
        </section>
      )}

      <section className="why" id="why">
        <div className="why-in">
          <div className="why-text">
            <p className="eyebrow light">Why book direct</p>
            <h2>The best rate, with nothing hidden</h2>
            <ol>
              <li><b>01</b><span><strong>Total price up front</strong>Per-night rates and the full stay total, before you pay.</span></li>
              <li><b>02</b><span><strong>Confirmed in seconds</strong>No waiting for an email. Your booking is live as soon as payment clears.</span></li>
              <li><b>03</b><span><strong>Change of plans?</strong>Cancel online up to 48 hours before check-in.</span></li>
            </ol>
            <button type="button" className="btn-gold" onClick={() => scrollToId('listings')}>Explore rooms</button>
          </div>
          <div className="why-img"><img src={IMG.suiteDouble} alt="A PrimeStay suite with a king bed and lounge" loading="lazy" /></div>
        </div>
      </section>

      <section className="sec" id="listings" aria-label="All rooms">
        <header className="sec-head"><div>
          <p className="eyebrow">{fmtDay(stay.checkIn)} &rarr; {fmtDay(stay.checkOut)} &middot; {nights} {nights === 1 ? 'night' : 'nights'}</p>
          <h2>{extra ? extra.label : smart ? 'Search results' : category === 'All' ? (place === 'All' ? 'Rooms available for your stay' : `Rooms at PrimeStay ${place}`) : `${category} rooms${place === 'All' ? '' : ' in ' + place}`}</h2></div></header>
        <div className="fbar">
          <div className="fgroup" role="group" aria-label="Hotels">
            <span className="fgroup-label"><PinIcon aria-hidden="true" />Hotel</span>
            <div className="ftabs">
              <button type="button" className={place === 'All' ? 'on' : ''} aria-pressed={place === 'All'} onClick={() => setPlace('All')}>All hotels</button>
              {LOCATIONS.map((l) => <button type="button" key={l.slug} className={place === l.name ? 'on' : ''} aria-pressed={place === l.name} onClick={() => setPlace(l.name)}>{l.name}</button>)}
            </div>
          </div>
          <div className="fgroup" role="group" aria-label="Room types">
            <span className="fgroup-label"><BedIcon aria-hidden="true" />Room type</span>
            <div className="ftabs">
              <button type="button" className={category === 'All' && !smart ? 'on' : ''} aria-pressed={category === 'All' && !smart} onClick={() => { setSmart(null); setExtra(null); setCategory('All'); }}>All types</button>
              {types.map((t) => <button type="button" key={t} className={category === t ? 'on' : ''} aria-pressed={category === t} onClick={() => { setSmart(null); setExtra(null); setCategory(t); }}>{t}</button>)}
            </div>
          </div>
          <div className="fmeta">
            <span aria-live="polite">{ready ? `${visible.length} ${visible.length === 1 ? 'room' : 'rooms'} available` : 'Loading rooms…'}</span>
            {(smart || q || extra || place !== 'All' || category !== 'All') && <button type="button" className="fclear" onClick={() => { setSmart(null); setQuery(''); setCategory('All'); setExtra(null); setPlace('All'); }}>Clear filters</button>}
          </div>
        </div>
        {ready && visible.length === 0
          ? <p className="ps-loading">No rooms match your search.</p>
          : <div className="rr-list">{visible.map((r, i) => <RoomRow key={r._id} room={r} index={i} />)}</div>}
      </section>

      <ScrollMarquee words={['Sandton', 'Sea Point', 'Umhlanga']} />

      <section className="sec hm-places" id="hotels" aria-label="Our hotels">
        <SectionHead eyebrow="Three hotels, one standard" title="Find your city" />
        <div className="hm-places-grid">
          {LOCATIONS.map((l) => (
            <article className="hm-place" key={l.slug}>
              <Carousel images={l.images} alt={l.title} ratio="4 / 3" />
              <div className="hm-place-body">
                <small>{l.city}, {l.province}</small>
                <h3>{l.title}</h3>
                <p><PinIcon aria-hidden="true" />{l.address.slice(0, 2).join(', ')}</p>
                <div className="hm-place-links">
                  <Link to={`/locations/${l.slug}`}>Explore <ArrowRightIcon aria-hidden="true" /></Link>
                  <button type="button" onClick={() => { setPlace(l.name); setCategory('All'); setSmart(null); setExtra(null); setTimeout(() => scrollToId('listings'), 50); }}>See rooms</button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="sec hm-faq" id="faq" aria-label="Frequently asked questions">
        <SectionHead eyebrow="Good to know" title="Frequently asked questions" />
        <Faq items={FAQS.slice(0, 6)} />
        <p className="hm-faq-more"><Link to="/faq">See all questions <ArrowRightIcon aria-hidden="true" /></Link></p>
      </section>

      {picked > 0 && barClosed !== picked &&
        <div className="ps-staybar" role="status">
          <div><small>{picked} {picked === 1 ? 'room' : 'rooms'} &middot; {nights} {nights === 1 ? 'night' : 'nights'}</small><strong>{formatPrice(getTotalCartAmount())}</strong></div>
          <Link to="/cart" className="ps-cta">Review your stay</Link>
          <button type="button" className="ps-staybar-x" aria-label="Close this bar" onClick={() => setBarClosed(picked)}>&times;</button>
        </div>}
    </div>
  );
};

export default Home;
