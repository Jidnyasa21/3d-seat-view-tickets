// ---------- Events ----------
export const EVENTS = [
  {
    id: 'nova-neon',
    artist: 'Nova Rays',
    title: 'Neon Skies World Tour',
    venue: 'Arena Central, Mumbai',
    date: '2027-02-14T19:30:00+05:30',
    genre: 'Synth Pop',
    accent: '#ff3d7f',
  },
  {
    id: 'the-echoes',
    artist: 'The Echoes',
    title: 'Midnight Frequencies',
    venue: 'Dome Stadium, Bengaluru',
    date: '2027-03-02T20:00:00+05:30',
    genre: 'Indie Rock',
    accent: '#3dd6ff',
  },
  {
    id: 'aurora-sessions',
    artist: 'DJ Aurora',
    title: 'Aurora Sessions Live',
    venue: 'Harbour Hall, Goa',
    date: '2027-03-21T21:00:00+05:30',
    genre: 'Electronic',
    accent: '#b46bff',
  },
];

// ---------- Venue sections (total capacity: 5,000) ----------
// type 'block': rows run across the venue, facing the stage
// type 'side' : rows run alongside the stage (left or right side)
export const SECTIONS = [
  // Ground floor, in front of and behind the stage
  { code: 'PLT', name: 'Platinum Pit', level: 'Ground', type: 'block', color: 0xffc83d, price: 6000,
    rows: 10, seats: 30, zStart: 3, depth: 1.1, spacing: 0.95, yBase: 0.1, rise: 0.12 },
  { code: 'GLD', name: 'Gold Floor', level: 'Ground', type: 'block', color: 0xff9f43, price: 3500,
    rows: 16, seats: 50, zStart: 16.5, depth: 1.1, spacing: 0.95, yBase: 1.3, rise: 0.12 },
  { code: 'SLV', name: 'Silver Floor Rear', level: 'Ground', type: 'block', color: 0x9ad0ff, price: 2000,
    rows: 14, seats: 60, zStart: 35, depth: 1.2, spacing: 0.95, yBase: 3.2, rise: 0.12 },

  // Ground floor, around the stage
  { code: 'SSL', name: 'Stage Side Left', level: 'Ground', type: 'side', side: -1, color: 0x3ddc97, price: 2800,
    rows: 10, seats: 16, xStart: 16, depth: 1.1, spacing: 0.95, zStart: 0, yBase: 0.1, rise: 0.1 },
  { code: 'SSR', name: 'Stage Side Right', level: 'Ground', type: 'side', side: 1, color: 0x3ddc97, price: 2800,
    rows: 10, seats: 16, xStart: 16, depth: 1.1, spacing: 0.95, zStart: 0, yBase: 0.1, rise: 0.1 },

  // 1st floor balcony
  { code: 'BAL', name: '1st Floor Balcony', level: '1st Floor', type: 'block', color: 0x3dd6ff, price: 1500,
    rows: 12, seats: 70, zStart: 46, depth: 1.1, spacing: 1.0, yBase: 8.4, rise: 0.28 },
  { code: 'BSL', name: '1st Floor Left Box', level: '1st Floor', type: 'side', side: -1, color: 0x6ea8ff, price: 1200,
    rows: 8, seats: 20, xStart: 35, depth: 1.1, spacing: 0.95, zStart: 46, yBase: 8.4, rise: 0.2 },
  { code: 'BSR', name: '1st Floor Right Box', level: '1st Floor', type: 'side', side: 1, color: 0x6ea8ff, price: 1200,
    rows: 8, seats: 20, xStart: 35, depth: 1.1, spacing: 0.95, zStart: 46, yBase: 8.4, rise: 0.2 },

  // 2nd floor
  { code: 'UPR', name: 'Upper Tier', level: '2nd Floor', type: 'block', color: 0xb46bff, price: 900,
    rows: 12, seats: 100, zStart: 62, depth: 1.1, spacing: 1.0, yBase: 14.6, rise: 0.3 },
  { code: 'USL', name: 'Upper Left', level: '2nd Floor', type: 'side', side: -1, color: 0xd08bff, price: 700,
    rows: 10, seats: 19, xStart: 52, depth: 1.1, spacing: 0.95, zStart: 62, yBase: 14.6, rise: 0.3 },
  { code: 'USR', name: 'Upper Right', level: '2nd Floor', type: 'side', side: 1, color: 0xd08bff, price: 700,
    rows: 10, seats: 19, xStart: 52, depth: 1.1, spacing: 0.95, zStart: 62, yBase: 14.6, rise: 0.3 },
];

// Point seats face toward the stage (approximate center of the stage)
const STAGE_TARGET = { x: 0, z: -5 };

// ---------- Build every seat ----------
export const SEATS = [];
export const SEAT_BY_ID = new Map();

for (const sec of SECTIONS) {
  for (let r = 0; r < sec.rows; r++) {
    for (let s = 0; s < sec.seats; s++) {
      let x;
      let y;
      let z;
      if (sec.type === 'block') {
        x = (s - (sec.seats - 1) / 2) * sec.spacing;
        z = sec.zStart + r * sec.depth;
        y = sec.yBase + r * sec.rise;
      } else {
        x = sec.side * (sec.xStart + r * sec.depth);
        z = sec.zStart + s * sec.spacing;
        y = sec.yBase + r * sec.rise;
      }
      const dx = STAGE_TARGET.x - x;
      const dz = STAGE_TARGET.z - z;
      const seat = {
        id: `${sec.code}-R${r + 1}-S${s + 1}`,
        section: sec,
        row: r + 1,
        num: s + 1,
        pos: [x, y, z],
        yaw: Math.atan2(-dx, -dz),
        price: sec.price,
        label: `${sec.name} · Row ${r + 1} · Seat ${s + 1}`,
        short: `${sec.code} R${r + 1} S${s + 1}`,
      };
      SEATS.push(seat);
      SEAT_BY_ID.set(seat.id, seat);
    }
  }
}

export const TOTAL_SEATS = SEATS.length;

// ---------- Deterministic "already sold" seats per event ----------
function hashString(str) {
  let h = 2166136261;
  for (const ch of str) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function seededRandom(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function preBookedSeats(eventId) {
  const rand = seededRandom(hashString(eventId));
  const sold = new Set();
  for (const seat of SEATS) {
    if (rand() < 0.22) sold.add(seat.id);
  }
  return sold;
}
