import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import './Motion.css';
import { ArrowUpIcon } from '../Icons';

/* ------------------------------------------------------------------------------------------
   Motion layer for the whole storefront.
   - scroll reveals: sections, cards and photos ease in as they enter the screen (staggered)
   - parallax: photos drift against the scroll; floating hero pictures bob
   - a scroll-progress bar, a floating back-to-top button, magnetic buttons
   Everything switches itself off for visitors who prefer reduced motion.
   ------------------------------------------------------------------------------------------ */

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

// one shared scroll loop for everything that needs it (parallax, progress bar, marquee)
const subscribers = new Set();
let ticking = false;
const onScroll = () => {
  if (ticking) return;
  ticking = true;
  requestAnimationFrame(() => { ticking = false; subscribers.forEach((fn) => fn()); });
};
export const subscribeScroll = (fn) => {
  if (!subscribers.size) {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }
  subscribers.add(fn);
  fn();
  return () => {
    subscribers.delete(fn);
    if (!subscribers.size) { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); }
  };
};

/* what animates how.  [selector, variant]  variants: up | mask | photo | zoom | line | fade */
const REVEAL = [
  ['.sec-head .eyebrow, .ed-sechead > p, .ed-eyebrow.dark', 'fade'],
  ['.sec-head h2, .ed-sechead h2, .ed-thin, .ed-cta h2, .hm-faq h2', 'mask'],
  ['.ed-sechead .ed-rule', 'line'],
  ['.rr-photo, .ed-row-img, .why-img, .st-spa-gallery button, .st-other', 'photo'],
  ['.st-gallery img', 'zoom'],
  ['.rr-card, .ed-row-text, .why-in > div:not(.why-img), .st-info, .st-form, .st-spa-text, .ed-intro p, .ed-cta > *', 'up'],
  ['.ed-feat, .ed-card, .ed-events li, .st-stats > div, .ed-faq-item, .hm-place, .type, .tile, .fbar, .trust li, .hm-faq-more, .ed-filters, .row-btns, .sec-head .link-btn, .ps-footer-top > *, .ps-footer-inner > div, .ps-footer-copy', 'up'],
];
const PARALLAX = [
  ['.ed-hero > img', 0.16, 1.16],
  ['.rr-photo img', 0.1, 1.14],
  ['.ed-row-img img', 0.09, 1.14],
  ['.why-img img', 0.09, 1.14],
  ['.hx-side.a', -0.1, 1],
  ['.hx-side.b', 0.13, 1],
];
const MAGNETIC = '.ed-btn, .rr-book, .sx-go, .btn, .sec-head .link-btn, .hm-place-links a, .hm-place-links button, .ps-cta, .btn-gold';

const Motion = () => {
  const { pathname } = useLocation();
  const barRef = useRef(null);
  const [showTop, setShowTop] = useState(false);

  /* ---------- reveal + parallax + magnetic ---------- */
  useEffect(() => {
    if (reduced() || !('IntersectionObserver' in window)) return undefined;
    document.documentElement.classList.add('mo-on');

    const revealIO = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        revealIO.unobserve(el);
        el.classList.add('is-in');
        // once it has arrived, hand the element back to its normal styles (hover effects etc.)
        setTimeout(() => { el.removeAttribute('data-reveal'); el.classList.remove('is-in'); el.style.removeProperty('--d'); }, 2200);
      }
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.1 });

    const visible = new Set();
    const parallaxIO = new IntersectionObserver((entries) => {
      for (const entry of entries) (entry.isIntersecting ? visible.add(entry.target) : visible.delete(entry.target));
    }, { rootMargin: '25% 0px 25% 0px' });

    const tick = () => {
      const vh = window.innerHeight;
      visible.forEach((el) => {
        const r = el.getBoundingClientRect();
        const speed = parseFloat(el.dataset.parallax) || 0;
        const centre = r.top + r.height / 2 - vh / 2;
        const limit = r.height * 0.07;
        const y = Math.max(-limit, Math.min(limit, -centre * speed));
        el.style.setProperty('--py', `${y.toFixed(1)}px`);
      });
    };
    const unsubscribe = subscribeScroll(tick);

    const scan = () => {
      for (const [selector, variant] of REVEAL) {
        const groups = new Map();
        document.querySelectorAll(selector).forEach((el) => {
          if (el.dataset.motion) return;
          if (el.closest('.hx, .ps-staybar, .lb, .ps-root, .nv')) return;   // hero & overlays have their own animation
          const box = el.getBoundingClientRect();
          if (box.width && (box.left >= window.innerWidth || box.right <= 0)) return;   // sideways-scrolling rows: never hide what is off screen
          el.dataset.motion = '1';
          el.dataset.reveal = variant;
          const parent = el.parentElement;
          const index = groups.get(parent) || 0;
          groups.set(parent, index + 1);
          el.style.setProperty('--d', `${Math.min(index * 90, 450)}ms`);
          revealIO.observe(el);
        });
      }
      for (const [selector, speed, scale] of PARALLAX) {
        document.querySelectorAll(selector).forEach((el) => {
          if (el.dataset.parallax) return;
          el.dataset.parallax = String(speed);
          el.style.setProperty('--ps', String(scale));
          parallaxIO.observe(el);
        });
      }
      document.querySelectorAll(MAGNETIC).forEach((el) => { el.dataset.magnetic = '1'; });
    };

    let scheduled = false;
    const schedule = () => { if (scheduled) return; scheduled = true; requestAnimationFrame(() => { scheduled = false; scan(); }); };
    scan();
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.getElementById('root') || document.body, { childList: true, subtree: true });

    /* magnetic buttons (mouse only) */
    let active = null;
    const reset = (el) => { if (el) el.style.translate = ''; };
    const onMove = (event) => {
      if (event.pointerType !== 'mouse') return;
      const el = event.target.closest?.('[data-magnetic]');
      if (el !== active) { reset(active); active = el; }
      if (!el) return;
      const r = el.getBoundingClientRect();
      const dx = Math.max(-9, Math.min(9, (event.clientX - (r.left + r.width / 2)) * 0.18));
      const dy = Math.max(-6, Math.min(6, (event.clientY - (r.top + r.height / 2)) * 0.22));
      el.style.translate = `${dx.toFixed(1)}px ${dy.toFixed(1)}px`;
    };
    const onLeave = () => { reset(active); active = null; };
    document.addEventListener('pointermove', onMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave);

    return () => {
      revealIO.disconnect(); parallaxIO.disconnect(); mutations.disconnect(); unsubscribe();
      document.removeEventListener('pointermove', onMove);
      document.documentElement.removeEventListener('mouseleave', onLeave);
    };
  }, [pathname]);

  /* ---------- scroll progress bar + back-to-top ---------- */
  useEffect(() => {
    let top = false;
    return subscribeScroll(() => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const y = window.scrollY;
      if (barRef.current) barRef.current.style.transform = `scaleX(${max > 0 ? Math.min(1, y / max) : 0})`;
      const now = y > 700;
      if (now !== top) { top = now; setShowTop(now); }
    });
  }, []);

  return (
    <>
      <div className="mo-progress" aria-hidden="true"><i ref={barRef} /></div>
      <button type="button" className={`mo-top${showTop ? ' on' : ''}`} aria-label="Back to top" tabIndex={showTop ? 0 : -1} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
        <ArrowUpIcon />
      </button>
    </>
  );
};

/* ---------- numbers that count up when they scroll into view ---------- */
export const CountUp = ({ to, decimals = 0, duration = 1500 }) => {
  const ref = useRef(null);
  const [value, setValue] = useState(reduced() ? to : 0);
  useEffect(() => {
    if (reduced() || !('IntersectionObserver' in window)) { setValue(to); return undefined; }
    let frame;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const step = (now) => {
        const t = Math.min(1, (now - start) / duration);
        const eased = t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
        setValue(to * eased);
        if (t < 1) frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    }, { threshold: 0.4 });
    if (ref.current) io.observe(ref.current);
    return () => { io.disconnect(); cancelAnimationFrame(frame); };
  }, [to, duration]);
  return <span ref={ref}>{Number(value).toFixed(decimals)}</span>;
};

/* ---------- big words that slide sideways as the page scrolls ---------- */
export const ScrollMarquee = ({ words }) => {
  const a = useRef(null);
  const b = useRef(null);
  const band = useRef(null);
  useEffect(() => {
    if (reduced()) return undefined;
    return subscribeScroll(() => {
      if (!band.current) return;
      const r = band.current.getBoundingClientRect();
      if (r.bottom < -200 || r.top > window.innerHeight + 200) return;
      const x = (r.top + r.height / 2 - window.innerHeight / 2) * 0.45;
      if (a.current) a.current.style.transform = `translate3d(${(x - 200).toFixed(1)}px,0,0)`;
      if (b.current) b.current.style.transform = `translate3d(${(-x - 600).toFixed(1)}px,0,0)`;
    });
  }, []);
  const row = Array.from({ length: 8 }, (_, i) => (
    <React.Fragment key={i}>{words.map((w) => <span key={w}>{w}</span>)}</React.Fragment>
  ));
  return (
    <div className="mo-marquee" ref={band} aria-hidden="true">
      <div className="mo-row outline" ref={a}>{row}</div>
      <div className="mo-row solid" ref={b}>{row}</div>
    </div>
  );
};

export default Motion;
