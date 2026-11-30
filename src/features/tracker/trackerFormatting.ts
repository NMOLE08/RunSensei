import type { UnitSystem } from '@/domain/training/entities';
import { metersToDisplay } from '@/domain/units';

export function distanceUnit(units: UnitSystem): 'km' | 'mi' { return units === 'imperial' ? 'mi' : 'km'; }
export function paceUnit(units: UnitSystem): 'min/km' | 'min/mi' { return units === 'imperial' ? 'min/mi' : 'min/km'; }
export function formatTrackerDistance(meters: number | null, units: UnitSystem): string {
  return meters === null || !Number.isFinite(meters) || meters < 0 ? '—' : metersToDisplay(meters, units).toFixed(2);
}
export function formatTrackerPace(secondsPerKm: number | null, units: UnitSystem): string {
  if (secondsPerKm === null || !Number.isFinite(secondsPerKm) || secondsPerKm <= 0) return '—';
  const seconds = Math.round(secondsPerKm * (units === 'imperial' ? 1.609344 : 1));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
export function formatTrackerTime(milliseconds: number): string {
  if (!Number.isFinite(milliseconds) || milliseconds < 0) return '—';
  const seconds = Math.floor(milliseconds / 1000);
  const minutes = Math.floor(seconds / 60);
  return seconds >= 3600
    ? `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`
    : `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}
