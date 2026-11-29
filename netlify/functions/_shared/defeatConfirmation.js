import { isDefeated } from './defeatAlerts.js'

export const DEFEAT_CONFIRMATION_POLICY = 'consecutive-records-and-live-recheck-v1'

// A stale timestamp alone is not enough: require unchanged records on adjacent
// monitor runs and a second fetch immediately before attempting delivery.
export function confirmsStoppedRecord(previous, current, verified, now = Date.now()) {
  const previousCheck = Date.parse(previous?.last_checked_at)
  const elapsed = now - previousCheck
  if (!Number.isFinite(previousCheck) || elapsed < 30_000 || elapsed > 3 * 60_000) return false
  const dates = [previous.last_api_date, current?.api_date, verified?.apiDate].map((value) => value ? Date.parse(value) : NaN)
  if (!dates.every(Number.isFinite) || !dates.every((value) => value === dates[0])) return false
  const waves = [previous.last_wave, current?.wave, verified?.wave]
  if (!waves.every((value) => typeof value === 'number' && Number.isFinite(value)) || !waves.every((value) => value === waves[0])) return false
  return isDefeated(verified.apiDate, now)
}

export function isOlderRecord(previous, current) {
  return Date.parse(current?.api_date) < Date.parse(previous?.last_api_date) ||
    (typeof previous?.last_wave === 'number' && typeof current?.wave === 'number' && current.wave < previous.last_wave)
}

export function hasUnnotifiedStop(character) {
  return !character.is_defeated || !character.last_notified_at ||
    Date.parse(character.defeated_at) > Date.parse(character.last_notified_at)
}
