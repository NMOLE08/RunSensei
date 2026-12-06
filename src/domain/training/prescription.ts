import type { UnitSystem } from './entities';
import type { PaceRange } from '@/domain/coaching/coachingEngineContracts';
import { metersToDisplay } from '@/domain/units';

export interface AuthoredStep { label: string; instruction: string; durationSeconds?: number; distanceMeters?: number; paceRange?: PaceRange; }
export interface AuthoredPrescription { week: number; target: { durationSeconds?: number; distanceMeters?: number }; purpose: string; effortCue: string; steps: AuthoredStep[]; approvedAlternatives: string[]; }

export function decodePrescription(value: string): AuthoredPrescription | null { try { const parsed = JSON.parse(value) as Partial<AuthoredPrescription>; if (!parsed.target || typeof parsed.purpose !== 'string' || typeof parsed.effortCue !== 'string' || !Array.isArray(parsed.steps) || !Array.isArray(parsed.approvedAlternatives)) return null; return parsed as AuthoredPrescription; } catch { return null; } }
export function formatTarget(prescription: AuthoredPrescription, units: UnitSystem): string | null { if (prescription.target.durationSeconds !== undefined) return `${Math.round(prescription.target.durationSeconds / 60)} min`; if (prescription.target.distanceMeters !== undefined) return `${metersToDisplay(prescription.target.distanceMeters, units).toFixed(units === 'metric' ? 1 : 2)} ${units === 'metric' ? 'km' : 'mi'}`; return null; }
export function resizeDurationPrescription(prescription: AuthoredPrescription, durationSeconds: number): AuthoredPrescription | null { const timed = prescription.steps.filter((step) => step.durationSeconds !== undefined); if (prescription.target.durationSeconds === undefined || timed.length !== 1 || timed[0].durationSeconds !== prescription.target.durationSeconds) return null; return { ...prescription, target: { ...prescription.target, durationSeconds }, steps: prescription.steps.map((step) => step === timed[0] ? { ...step, durationSeconds } : step) }; }
