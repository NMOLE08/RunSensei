import { useSelectedCoach } from '@/features/coaches/useSelectedCoach';

let mockAuth: { user: { id: string } | null; status: string; onboarding: { answers: { coachId: string } } | null };
let mockFallback: { ownerId: string; coach: string | null } | null;
let mockEffect: () => (() => void) | undefined;
let mockLoadDraft: jest.Mock;
let mockCache: jest.Mock;
const mockSetFallback = jest.fn((value) => { mockFallback = value; });
jest.mock('react', () => ({
  useState: () => [mockFallback, mockSetFallback],
  useEffect: (effect: typeof mockEffect) => { mockEffect = effect; },
}));
jest.mock('@/features/auth/AuthProvider', () => ({ useAuth: () => mockAuth }));
jest.mock('@/data/expoSqliteDatabase', () => ({ openAppDatabase: async () => ({}) }));
jest.mock('@/data/migrations', () => ({ migrate: async () => {} }));
jest.mock('@/data/fitnessAssessmentRepository', () => ({ FitnessAssessmentRepository: jest.fn((_db: unknown, ownerId: string) => ({ loadDraft: () => mockLoadDraft(ownerId) })) }));
jest.mock('@/services/account/accountStateCache', () => ({ readCachedOnboardingState: (ownerId: string) => mockCache(ownerId) }));
const flush = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
beforeEach(() => {
  mockAuth = { user: { id: 'a' }, status: 'ready', onboarding: null };
  mockFallback = null;
  mockLoadDraft = jest.fn(async () => ({ coachId: 'moss' }));
  mockCache = jest.fn(async () => ({ answers: { coachId: 'jett' } }));
  mockSetFallback.mockClear();
});
test('prefers restored current-account answers without reading storage', () => {
  mockAuth.onboarding = { answers: { coachId: 'jett' } };
  mockFallback = { ownerId: 'a', coach: 'moss' };
  expect(useSelectedCoach()).toBe('jett');
  mockEffect();
  expect(mockLoadDraft).not.toHaveBeenCalled();
});
test('does not use onboarding left over while another account is restoring', async () => {
  mockAuth.status = 'initializing';
  mockAuth.onboarding = { answers: { coachId: 'jett' } };
  expect(useSelectedCoach()).toBeNull();
  mockEffect();
  await flush();
  expect(mockLoadDraft).toHaveBeenCalledWith('a');
  expect(useSelectedCoach()).toBe('moss');
});
test('rejects former-owner selection immediately and ignores their late storage read', async () => {
  let resolve!: (value: { coachId: string }) => void;
  mockLoadDraft.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  useSelectedCoach();
  const cleanup = mockEffect();
  await flush();
  cleanup?.();
  mockAuth.user = { id: 'b' };
  mockFallback = { ownerId: 'a', coach: 'jett' };
  expect(useSelectedCoach()).toBeNull();
  resolve({ coachId: 'jett' });
  await flush();
  expect(mockSetFallback).not.toHaveBeenCalled();
  mockEffect();
  await flush();
  expect(useSelectedCoach()).toBe('moss');
  expect(mockLoadDraft).toHaveBeenLastCalledWith('b');
});
test('uses the owner-keyed cache when the assessment has no selected coach', async () => {
  mockLoadDraft.mockResolvedValueOnce(null);
  useSelectedCoach();
  mockEffect();
  await flush();
  expect(mockCache).toHaveBeenCalledWith('a');
  expect(useSelectedCoach()).toBe('jett');
  mockAuth.user = null;
  expect(useSelectedCoach()).toBeNull();
});
