const requestPattern = /^[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i;

export function canMonitor(grants) {
  return grants.some(grant => grant.scope.type === 'GLOBAL' && grant.permissions.includes('monitoring.read'));
}

export function intakeBody(input) {
  const { action,reason,version,requestId } = input;
  if (!['PAUSE','RESUME'].includes(action) || !Number.isSafeInteger(version) || version < 0 ||
      typeof requestId !== 'string' || !requestPattern.test(requestId) || typeof reason !== 'string' ||
      reason.trim().length < 10 || reason.length > 300 || /[\p{C}]/u.test(reason)) return null;
  return {action,reason:reason.trim(),version,requestId};
}

export const oppositeIntake = state => ({OPEN:'PAUSE', PAUSED:'RESUME'})[state];

export const formatAge = seconds => {
  if (!Number.isSafeInteger(seconds) || seconds < 0) return 'Unavailable';
  if (seconds < 60) return 'Under 1 min';
  if (seconds < 3600) return Math.floor(seconds / 60) + ' min';
  return Math.floor(seconds / 3600) + ' h ' + Math.floor(seconds % 3600 / 60) + ' min';
};
