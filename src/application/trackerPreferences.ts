import { getTrackerOwnerId } from './trackerIdentity';
import { openAppDatabase } from '@/data/expoSqliteDatabase';
import { migrate } from '@/data/migrations';
import { TrainingRepository } from '@/data/repositories';
import type { UnitSystem } from '@/domain/training/entities';

export function trackerUnitsSettingKey(ownerId: string): string {
  return `tracker:${ownerId}:units`;
}

async function preferences(ownerId: string) {
  const db = await openAppDatabase();
  await migrate(db, new Date().toISOString());
  return { repository: new TrainingRepository(db), key: trackerUnitsSettingKey(ownerId) };
}
// Shared across screen hook instances: a focus read after a Settings save must
// wait for that write, even while Settings is still completing its identity read.
let pendingWrite: Promise<void> = Promise.resolve();
export async function getTrackerUnits(): Promise<UnitSystem> {
  await pendingWrite.catch(() => undefined);
  const ownerId = await getTrackerOwnerId({ readOnly: true });
  const { repository, key } = await preferences(ownerId);
  const saved = await repository.getAppSetting(key);
  return saved === 'imperial' ? 'imperial' : 'metric';
}
export function saveTrackerUnits(units: UnitSystem): Promise<void> {
  const previous = pendingWrite;
  const write = (async () => {
    const ownerId = await getTrackerOwnerId({ readOnly: true });
    await previous.catch(() => undefined);
    const { repository, key } = await preferences(ownerId);
    await repository.setAppSetting(key, units);
  })();
  pendingWrite = write;
  return write;
}
