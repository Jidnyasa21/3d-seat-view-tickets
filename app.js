import { EVENTS, SECTIONS, SEATS, SEAT_BY_ID, TOTAL_SEATS, preBookedSeats } from './data.js';
import { SeatMap } from './seatmap.js';

const STORE_KEY = 'neonstage.bookings.v2';
const MAX_SEATS = 8;
const FEE_RATE = 0.1;
const LEVELS = ['Ground', '1st Floor', '2nd Floor'];
const FROM_PRICE = Math.min(...SECTIONS.map((s) => s.price));

const app = document.getElementById('app');
const dialog = document.getElementById('checkout');

let seatMap = null;
let currentEvent = null;
let selected = new Set();
let taken = new Set();
let lastSelected = null;
let viewingSeatId = null;

/* ---------- Helpers ---------- */

const $ = (sel, root = document) => root.querySelector(sel);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[c]));
const inr = (n) => '₹' + n.toLocaleString('en-IN');
const hexColor = (n) => '#' + n.toString(16).padStart(6, '0');
const fmtDate = (iso) => new Date(iso).toLocaleString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
  hour: 'numeric', minute: '2-digit',
});
const notFound = (msg) => `<p class="empty">${msg} <a href="#/events">Back to events</a></p>`;
const seatNames = (ids) => ids.map((id) => SEAT_BY_ID.get(id)?.short ?? id).join(', ');

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 2800);
}

const seatSort = (a, b) => {
  const A = SEAT_BY_ID.get(a);
  const B = SEAT_BY_ID.get(b);
  return SEATS.indexOf(A) - SEATS.indexOf(B);
};
const priceOf = (id) => SEAT_BY_ID.get(id).price;
function totals(seats) {
  const subtotal = seats.reduce((sum, id) => sum + priceOf(id), 0);
  const fee = Math.round(subtotal * FEE_RATE);
  return { subtotal, fee, total: subtotal + fee };
}

/* ---------- Storage ---------- */

const loadBookings = () => {
  try { return JSON.parse(localStorage.getItem(STORE_KEY)) || []; } catch { return []; }
};
const saveBookings = (list) => localStorage.setItem(STORE_KEY, JSON.stringify(list));

function takenSeatsFor(eventId) {
  const sold = new Set(preBookedSeats(eventId));
  loadBookings()
    .filter((b) => b.eventId === eventId)
    .forEach((b) => b.seats.forEach((s) => sold.add(s)));
  return sold;
}

function availability(soldSet) {
  const left = {};
  SECTIONS.forEach((s) => { left[s.code] = 0; });
  SEATS.forEach((seat) => {
    if (!soldSet.has(seat.id)) left[seat.section.code] += 1;
  });
  return left;
}

/* ---------- Router ---------- */

function leaveBooking() {
  if (seatMap) { seatMap.dispose(); seatMap = null; }
  selected = new Set();
  lastSelected = null;
  viewingSeatId = null;
  currentEvent = null;
}

function route() {
  leaveBooking();
  const [, page, arg] = (location.hash.replace(/^#/, '') || '/events').split('/');
  if (page === 'event') return renderEvent(arg);
  if (page === 'booking') return renderConfirmation(arg);
  if (page === 'bookings') return renderMyBookings();
  renderEvents();
}
window.addEventListener('hashchange', route);

/* ---------- Event list ---------- */

function eventCard(e) {
  return `
    <a class="card" href="#/event/${e.id}" style="--accent:${e.accent}">
      <div class="card-art"><span class="genre">${esc(e.genre)}</span></div>
      <div class="card-body">
        <h2>${esc(e.artist)}</h2>
        <p>${esc(e.title)}</p>
        <p>📍 ${esc(e.venue)}</p>
        <p>🗓 ${fmtDate(e.date)}</p>
        <div class="card-foot">
          <span>From <strong>${inr(FROM_PRICE)}</strong></span>
          <span class="cta">Pick seats →</span>
        </div>
      </div>
    </a>`;
}

function renderEvents() {
  app.innerHTML = `
    <section class="hero">
      <h1>Feel the <span>live</span> energy.</h1>
      <p>${TOTAL_SEATS.toLocaleString('en-IN')} seats · three levels · pick yours in 3D.</p>
      <input id="search" type="search" placeholder="Search artist, city or venue…" aria-label="Search events" />
    </section>
    <section class="grid" id="grid"></section>`;

  const draw = (q) => {
    const needle = q.toLowerCase();
    const list = EVENTS.filter((e) => (e.artist + e.title + e.venue).toLowerCase().includes(needle));
    $('#grid').innerHTML = list.length
      ? list.map(eventCard).join('')
      : `<p class="empty">No events match “${esc(q)}”.</p>`;
  };
  $('#search').addEventListener('input', (e) => draw(e.target.value.trim()));
  draw('');
}

/* ---------- Booking page ---------- */

function renderEvent(id) {
  const ev = EVENTS.find((e) => e.id === id);
  if (!ev) { app.innerHTML = notFound('Event not found.'); return; }
  currentEvent = ev;
  taken = takenSeatsFor(ev.id);
  const left = availability(taken);

  app.innerHTML = `
    <section class="booking" style="--accent:${ev.accent}">
      <aside class="panel left-scroll">
        <a href="#/events" class="back">← All events</a>
        <h1>${esc(ev.artist)}</h1>
        <p class="muted">${esc(ev.title)}</p>
        <ul class="meta">
          <li>📍 ${esc(ev.venue)}</li>
          <li>🗓 ${fmtDate(ev.date)}</li>
          <li>🎟 Capacity: ${TOTAL_SEATS.toLocaleString('en-IN')} seats</li>
        </ul>
        ${LEVELS.map((lvl) => `
          <div class="level">${lvl}</div>
          ${SECTIONS.filter((s) => s.level === lvl).map((s) => `
            <div class="sec-row">
              <i style="background:${hexColor(s.color)}"></i>
              <span>${esc(s.name)}</span>
              <b>${inr(s.price)}</b>
              <small>${left[s.code]} of ${s.rows * s.seats} left</small>
            </div>`).join('')}`).join('')}
      </aside>

      <div>
        <div class="seatmap-wrap" id="wrap">
          <div id="seatmap" class="seatmap"></div>
          <div class="map-tools">
            <button class="btn small" id="resetBtn">⟲ Reset view</button>
          </div>
          <div class="seat-tip" id="seatTip" hidden></div>
          <div class="seat-hud" id="seatHud" hidden>
            <button class="btn small" id="prevSeat" aria-label="Previous selected seat">‹</button>
            <div><small>Seat view</small><b id="hudLabel"></b></div>
            <button class="btn small" id="nextSeat" aria-label="Next selected seat">›</button>
            <button class="btn small primary" id="exitSeat">Exit</button>
          </div>
        </div>
        <p class="hint">Drag to orbit · Scroll to zoom · Click a seat to select · Hover for details</p>
      </div>

      <aside class="panel cart" id="cart"></aside>
    </section>`;

  $('#resetBtn').addEventListener('click', resetToOverview);
  $('#exitSeat').addEventListener('click', resetToOverview);
  $('#prevSeat').addEventListener('click', () => cycleSeatView(-1));
  $('#nextSeat').addEventListener('click', () => cycleSeatView(1));

  try {
    seatMap = new SeatMap($('#seatmap'), {
      booked: taken,
      selected,
      onSeatClick: toggleSeat,
      onSeatHover: showTip,
      onModeChange: (mode) => { if (mode === 'overview') hideHud(); },
    });
  } catch (err) {
    console.error(err);
    $('#seatmap').innerHTML = `<p class="empty">The 3D view needs WebGL. Please try a current browser.</p>`;
  }
  renderCart();
}

function showTip(id, x, y) {
  const tip = $('#seatTip');
  const wrap = $('#wrap');
  if (!tip || !wrap) return;
  if (!id) { tip.hidden = true; return; }
  const s = SEAT_BY_ID.get(id);
  const status = taken.has(id) ? 'Booked' : selected.has(id) ? 'Selected' : 'Available';
  tip.innerHTML = `<b>${esc(s.label)}</b>${inr(s.price)} · ${status}`;
  const r = wrap.getBoundingClientRect();
  tip.style.left = `${x - r.left + 16}px`;
  tip.style.top = `${y - r.top + 16}px`;
  tip.hidden = false;
}

/* ---------- Seat view ---------- */

function enterSeatView(id) {
  viewingSeatId = id;
  $('#hudLabel').textContent = SEAT_BY_ID.get(id).label;
  $('#seatHud').hidden = false;
  $('#seatTip').hidden = true;
  seatMap?.viewFromSeat(id);
}

function cycleSeatView(step) {
  const list = [...selected].sort(seatSort);
  if (!list.length) return resetToOverview();
  const idx = list.indexOf(viewingSeatId);
  const n = list.length;
  const next = idx < 0 ? 0 : (idx + step + n) % n;
  enterSeatView(list[next]);
}

function hideHud() {
  const hud = $('#seatHud');
  if (hud) hud.hidden = true;
  viewingSeatId = null;
}

function resetToOverview() {
  hideHud();
  seatMap?.resetView();
}

/* ---------- Selection ---------- */

function renderCart() {
  const cart = $('#cart');
  if (!cart) return;
  const seats = [...selected].sort(seatSort);
  const t = totals(seats);
  const target = lastSelected && selected.has(lastSelected) ? lastSelected : seats[seats.length - 1];

  cart.innerHTML = `
    <h3>Your selection <span class="count">${seats.length}/${MAX_SEATS}</span></h3>
    ${seats.length
      ? `<div class="chips">${seats.map((id) => `
          <button class="chip" data-seat="${id}" title="Remove seat">
            ${SEAT_BY_ID.get(id).short} ×
          </button>`).join('')}</div>
         <button class="btn seat-view-btn" id="viewBtn">👁 Seat view: ${SEAT_BY_ID.get(target).short}</button>`
      : `<p class="muted">Click seats on the map to add them.</p>`}
    <dl class="sum">
      <dt>Subtotal</dt><dd>${inr(t.subtotal)}</dd>
      <dt>Convenience fee (10%)</dt><dd>${inr(t.fee)}</dd>
      <dt class="grand">Total</dt><dd class="grand">${inr(t.total)}</dd>
    </dl>
    <button class="btn primary wide" id="checkoutBtn" ${seats.length ? '' : 'disabled'}>Checkout</button>
    ${seats.length ? `<button class="btn wide" id="clearBtn">Clear selection</button>` : ''}`;

  cart.querySelectorAll('[data-seat]').forEach((b) =>
    b.addEventListener('click', () => toggleSeat(b.dataset.seat)));
  $('#viewBtn')?.addEventListener('click', () => enterSeatView(target));
  $('#checkoutBtn')?.addEventListener('click', openCheckout);
  $('#clearBtn')?.addEventListener('click', () => {
    selected.clear();
    if (viewingSeatId) resetToOverview();
    syncMap();
    renderCart();
  });
}

function syncMap() {
  seatMap?.setState(taken, selected);
}

function toggleSeat(id) {
  if (taken.has(id)) return toast('That seat is already booked.');
  if (selected.has(id)) {
    selected.delete(id);
    if (viewingSeatId === id) cycleSeatView(1);
  } else {
    if (selected.size >= MAX_SEATS) return toast(`You can book up to ${MAX_SEATS} seats at a time.`);
    selected.add(id);
    lastSelected = id;
  }
  syncMap();
  renderCart();
}

/* ---------- Checkout ---------- */

function openCheckout() {
  const seats = [...selected].sort(seatSort);
  if (!seats.length) return;
  const t = totals(seats);

  dialog.innerHTML = `
    <form id="payForm" class="form" novalidate>
      <div class="dlg-head">
        <h2>Checkout</h2>
        <button type="button" class="icon" id="closeDlg" aria-label="Close">✕</button>
      </div>
      <p class="muted">${esc(currentEvent.artist)} · ${fmtDate(currentEvent.date)}</p>
      <p class="seatline">Seats: <strong>${seatNames(seats)}</strong></p>

      <label>Full name
        <input name="name" autocomplete="name" placeholder="As on your ID" />
      </label>
      <label>Email
        <input name="email" type="email" autocomplete="email" placeholder="you@example.com" />
      </label>
      <label>Phone
        <input name="phone" type="tel" autocomplete="tel" placeholder="+91 98xxxxxxx" />
      </label>

      <p class="err" id="formErr"></p>
      <div class="pay-total"><span>Pay now</span><strong>${inr(t.total)}</strong></div>
      <button class="btn primary wide" id="payBtn" type="submit">Pay ${inr(t.total)} (demo)</button>
      <p class="fine">Demo checkout: no real payment is taken.</p>
    </form>`;

  dialog.showModal();
  $('#closeDlg', dialog).addEventListener('click', () => dialog.close());
  $('#payForm', dialog).addEventListener('submit', (e) => {
    e.preventDefault();
    handlePay(seats, t);
  });
}

function handlePay(seats, t) {
  const form = $('#payForm', dialog);
  const name = form.elements.name.value.trim();
  const email = form.elements.email.value.trim();
  const phone = form.elements.phone.value.trim();
  const err = $('#formErr', dialog);

  if (name.length < 2) return (err.textContent = 'Please enter your full name.');
  if (!/^\S+@\S+\.\S+$/.test(email)) return (err.textContent = 'Please enter a valid email address.');
  if (!/^[0-9+ ]{8,15}$/.test(phone)) return (err.textContent = 'Please enter a valid phone number.');
  err.textContent = '';

  const btn = $('#payBtn', dialog);
  btn.disabled = true;
  btn.textContent = 'Processing…';

  setTimeout(() => {
    // Re-check availability in case another tab booked a seat meanwhile
    taken = takenSeatsFor(currentEvent.id);
    const conflicts = seats.filter((s) => taken.has(s));
    if (conflicts.length) {
      conflicts.forEach((s) => selected.delete(s));
      dialog.close();
      toast(`Sorry, ${seatNames(conflicts)} just sold out. Please pick again.`);
      syncMap();
      renderCart();
      return;
    }

    const ref = 'NS-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const booking = {
      ref,
      eventId: currentEvent.id,
      seats,
      name,
      email,
      phone,
      ...t,
      createdAt: new Date().toISOString(),
    };
    saveBookings([...loadBookings(), booking]);
    selected.clear();
    dialog.close();
    location.hash = `#/booking/${ref}`;
  }, 1200);
}

/* ---------- Ticket ---------- */

function barcodeSVG(text) {
  let bars = '';
  let x = 0;
  const bar = () => { bars += `<rect x="${x}" y="0" width="2" height="60"/>`; x += 2.5; };
  bar();
  x += 1.5;
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    for (let i = 7; i >= 0; i--) {
      if ((code >> i) & 1) bar();
      else x += 2.5;
    }
    x += 1.5;
  }
  return `<svg class="barcode" viewBox="0 0 ${x} 60" preserveAspectRatio="none">${bars}</svg>`;
}

function renderConfirmation(ref) {
  const b = loadBookings().find((x) => x.ref === ref);
  if (!b) { app.innerHTML = notFound('Booking not found.'); return; }
  const ev = EVENTS.find((e) => e.id === b.eventId);

  app.innerHTML = `
    <section class="ticket-page">
      <div class="success">✔ Booking confirmed</div>
      <article class="ticket" style="--accent:${ev.accent}">
        <div class="ticket-main">
          <p class="kicker">${esc(ev.artist)}</p>
          <h2>${esc(ev.title)}</h2>
          <p>📍 ${esc(ev.venue)}</p>
          <p>🗓 ${fmtDate(ev.date)}</p>
          <div class="ticket-grid">
            <div><small>Seats</small><b>${seatNames(b.seats)}</b></div>
            <div><small>Attendee</small><b>${esc(b.name)}</b></div>
            <div><small>Booking ref</small><b>${b.ref}</b></div>
            <div><small>Paid</small><b>${inr(b.total)}</b></div>
          </div>
        </div>
        <div class="ticket-stub">
          ${barcodeSVG(b.ref)}
          <code>${b.ref}</code>
        </div>
      </article>
      <div class="actions">
        <button class="btn" id="printBtn">Print ticket</button>
        <a class="btn primary" href="#/bookings">My tickets</a>
        <a class="btn" href="#/events">Browse events</a>
      </div>
    </section>`;

  $('#printBtn').addEventListener('click', () => window.print());
}

/* ---------- My tickets ---------- */

function renderMyBookings() {
  const list = loadBookings();
  app.innerHTML = `
    <section class="hero">
      <h1>My <span>tickets</span></h1>
      <p>Bookings are saved on this device.</p>
    </section>
    <section class="list" id="list"></section>`;

  const container = $('#list');
  if (!list.length) {
    container.innerHTML = `<p class="empty">No bookings yet. <a href="#/events">Find a show →</a></p>`;
    return;
  }

  container.innerHTML = list.map((b) => {
    const ev = EVENTS.find((e) => e.id === b.eventId);
    return `
      <article class="row" style="--accent:${ev?.accent ?? '#ffffff'}">
        <div>
          <h3>${esc(ev?.artist ?? 'Event')}</h3>
          <p class="muted">${ev ? fmtDate(ev.date) : ''} · Seats ${seatNames(b.seats)}</p>
          <small class="muted">Ref ${b.ref} · ${inr(b.total)}</small>
        </div>
        <div class="row-actions">
          <a class="btn" href="#/booking/${b.ref}">View</a>
          <button class="btn danger" data-cancel="${b.ref}">Cancel</button>
        </div>
      </article>`;
  }).join('');

  container.addEventListener('click', (e) => {
    const ref = e.target.dataset.cancel;
    if (!ref) return;
    if (!confirm('Cancel this booking? The seats will be released.')) return;
    saveBookings(loadBookings().filter((b) => b.ref !== ref));
    toast('Booking cancelled.');
    renderMyBookings();
  });
}

/* ---------- Start ---------- */
route();
