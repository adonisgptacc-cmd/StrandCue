import { clearActivityDrafts } from './activity-drafts';
import { secureStorage } from './client';
import { clearReminderOwnerState } from './reminder-owner-lifecycle';
import { clearSafetyStop, setAsideSafetyStop } from './safety/safety-stop-store';
import { clearServiceDrafts } from './service-form';
import { clearShelfDrafts } from './shelf-drafts';
import { clearToolDrafts } from './tool-drafts';
import { createWeatherStorage } from './weather/weather-storage';

/**
 * Removes everything this device keeps for one account. Each part is attempted
 * even when another fails, so one fault cannot leave the rest behind; the
 * failure is still reported so the person is told before sharing the device.
 */
export async function clearOwnerDeviceData(owner: string): Promise<void> {
  await clearDevice(owner, clearSafetyStop);
}

/**
 * The same, for a session that ended without the person signing out: revoked,
 * expired or replaced. They were never asked, so a safety stop the server does
 * not have yet stays and is sent when they sign in again.
 */
export async function clearEndedSession(owner: string): Promise<void> {
  await clearDevice(owner, setAsideSafetyStop);
}

async function clearDevice(owner: string, endSafetyStop: typeof clearSafetyStop): Promise<void> {
  const results = await Promise.allSettled([
    async () => secureStorage.removeItem(`strandcue-draft-${owner}`),
    async () => secureStorage.removeItem(`strandcue-export-last-${owner}`),
    async () => clearServiceDrafts(secureStorage, owner),
    async () => clearShelfDrafts(secureStorage, owner),
    async () => clearToolDrafts(secureStorage, owner),
    async () => clearActivityDrafts(secureStorage, owner),
    async () => clearReminderOwnerState(owner),
    async () => endSafetyStop(secureStorage, owner),
    async () => createWeatherStorage(secureStorage, owner).clearOwner(),
  ].map(clear => clear()));
  if (results.some(result => result.status === 'rejected')) throw new Error('device-cleanup-incomplete');
}
