export function initialsFor(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'T';

  const initials = words.map((word) => Array.from(word)[0] ?? '');
  return (words.length === 1 ? initials[0] : initials[0] + initials[initials.length - 1]).toUpperCase() || 'T';
}

export function profileTotals(
  items: readonly { mode: 'run' | 'walk'; distanceMeters: number | null; gps: boolean }[],
): { runs: number; walks: number; meters: number | null } {
  let runs = 0;
  let walks = 0;
  let meters = 0;
  let measured = false;

  for (const item of items) {
    if (item.mode === 'run') runs++;
    else walks++;

    if (item.gps && typeof item.distanceMeters === 'number' && Number.isFinite(item.distanceMeters) && item.distanceMeters >= 0) {
      meters += item.distanceMeters;
      measured = true;
    }
  }

  return { runs, walks, meters: items.length === 0 ? 0 : measured ? meters : null };
}

export function formatBirthInput(value: string): string {
  const digits = value.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}
