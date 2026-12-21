import { formatBirthInput, initialsFor, profileTotals } from '@/features/profile/profilePresentation';

test('uses the first and last names and supports a blank profile', () => {
  expect(initialsFor('  Maya  Anne Chen ')).toBe('MC');
  expect(initialsFor('Éva')).toBe('É');
  expect(initialsFor('')).toBe('T');
});

test('formats a birthday progressively and caps the entry at eight digits', () => {
  expect(formatBirthInput('200102')).toBe('2001-02');
  expect(formatBirthInput('2001-02-03x45')).toBe('2001-02-03');
});

test('counts runs and walks, excluding unmeasured or invalid distances from totals', () => {
  expect(profileTotals([
    { mode: 'walk', gps: true, distanceMeters: 1234 },
    { mode: 'walk', gps: true, distanceMeters: NaN },
    { mode: 'run', gps: true, distanceMeters: 5000 },
    { mode: 'run', gps: false, distanceMeters: 400 },
  ])).toEqual({ runs: 2, walks: 2, meters: 6234 });
  expect(profileTotals([{ mode: 'walk', gps: false, distanceMeters: null }]).meters).toBeNull();
  expect(profileTotals([])).toEqual({ runs: 0, walks: 0, meters: 0 });
});
