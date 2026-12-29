// The one list of what a team login can be allowed to do. The server checks it, the People screen draws it.
export const PERMISSIONS = [
  { group: 'Stock', items: [
    { key: 'items.add', label: 'Add new items' },
    { key: 'items.edit', label: 'Edit item details', hint: 'Name, box ID, category, notes, low-stock level' },
    { key: 'items.count', label: 'Update quantities and status' },
    { key: 'items.move', label: 'Move items and boxes to another shelf' },
    { key: 'items.delete', label: 'Remove items', hint: 'Removed items go to the bin, where an admin can restore them' },
  ] },
  { group: 'Pictures', items: [
    { key: 'photos.add', label: 'Add pictures' },
    { key: 'photos.edit', label: 'Replace pictures and edit captions' },
    { key: 'photos.delete', label: 'Remove pictures' },
  ] },
  { group: 'Packing', items: [
    { key: 'packing.use', label: 'Tick off packing lists', hint: 'Also finishes a list, which updates stock' },
    { key: 'packing.manage', label: 'Create and edit packing lists' },
  ] },
  { group: 'Other', items: [
    { key: 'problems.report', label: 'Report problems' },
    { key: 'export', label: 'Export the sheet' },
  ] },
];
export const ALL_PERMS = PERMISSIONS.flatMap(g => g.items.map(i => i.key));
const make = keys => Object.fromEntries(ALL_PERMS.map(k => [k, keys.includes(k)]));
export const PRESETS = [
  { name: 'Look only', about: 'Finds things. Changes nothing.', perms: make(['problems.report']) },
  { name: 'Packer', about: 'Finds things and ticks off packing lists.', perms: make(['problems.report', 'packing.use']) },
  { name: 'Stock helper', about: 'Packs, adds items and pictures, and counts. Cannot remove.',
    perms: make(['problems.report', 'packing.use', 'items.add', 'items.count', 'photos.add']) },
  { name: 'Everything', about: 'All stock work. No access to people or activity.', perms: make(ALL_PERMS) },
];
export const can = (user, key) => !!user && (user.role === 'admin' || !!user.perms?.[key]);
export const STATUSES = ['To count', 'Counted', 'Verified', 'Check label'];
export const PROBLEMS = { missing: "Can't find it", low: 'Running low', damaged: 'Damaged', wrong: 'Label or location is wrong', other: 'Something else' };
