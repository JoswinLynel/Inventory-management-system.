// Walls, shelves and lockers. Location codes match the workbook: wall + shelf + bay (A4L), CXR, Locker 2.
export const DEFAULT_SETTINGS = {
  id: 'main',
  company: 'OoberKids Republic',
  walls: [
    { code: 'A', from: 1, to: 5, color: '#e5484d', loose: false },
    { code: 'B', from: 0, to: 5, color: '#4f7cff', loose: false },
    { code: 'C', from: 1, to: 5, color: '#d9a566', loose: true },
    { code: 'D', from: 1, to: 5, color: '#9aa4b2', loose: false },
  ],
  lockers: [
    { code: 'Locker 2', about: 'beside Wall A right bay (crates 2.1 to 2.4)' },
    { code: 'Locker 3', about: '' },
  ],
  categories: ['Science', 'Safety / PPE', 'Soap making', 'Candles', 'Bath bombs & Cosmetics', 'Measuring & Containers',
    'Tools & Equipment', 'Birthday party', 'Arts & Crafts', 'Balloons', 'Electricity & Magnets', 'Optical illusions',
    'Themed (Halloween, Italian)', 'Craft supplies', 'Other'],
  shelfNotes: { B1L: 'Main physics section', B1R: 'Main physics section' },
  feed: null,
};
export const LOCKER_COLOR = '#b58cff';
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

export function wallLocations(w) {
  const out = [];
  for (const s of range(w.from, w.to)) for (const bay of ['L', 'R']) {
    const edge = s === w.from ? ' (top)' : s === w.to ? ' (bottom)' : '';
    out.push({ code: `${w.code}${s}${bay}`, wall: w.code, shelf: s, bay, color: w.color,
      meaning: `Wall ${w.code} - ${bay === 'L' ? 'Left' : 'Right'} bay - Shelf ${s}${edge}`,
      say: `Wall ${w.code}, shelf ${s}, ${bay === 'L' ? 'left' : 'right'} side`, edge: edge.trim() });
  }
  if (w.loose) out.push({ code: `${w.code}XR`, wall: w.code, shelf: null, bay: 'R', color: w.color,
    meaning: `Wall ${w.code} - Right bay - shelf not yet confirmed`, say: `Wall ${w.code}, right side (shelf not confirmed)`, edge: '' });
  return out;
}
export function allLocations(settings) {
  return [
    ...settings.walls.flatMap(wallLocations),
    ...settings.lockers.map(l => ({ code: l.code, wall: 'Locker', shelf: null, bay: null, color: LOCKER_COLOR,
      meaning: l.code + (l.about ? ' - ' + l.about : ''), say: l.code + (l.about ? ', ' + l.about.replace(/ \(.*\)/, '') : ''), edge: '' })),
  ];
}
