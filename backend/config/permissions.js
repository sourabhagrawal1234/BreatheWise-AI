export const STAFF_PERMISSIONS = Object.freeze({
  VIEW_DASHBOARD: 'view_dashboard',
  VIEW_PROVIDER_STATUS: 'view_provider_status',
  REVIEW_ISSUES: 'review_issues',
  VIEW_FEEDBACK: 'view_feedback',
  MANAGE_FEEDBACK: 'manage_feedback',
  VIEW_ADVISORIES: 'view_advisories',
  DRAFT_ADVISORIES: 'draft_advisories',
  PUBLISH_ADVISORIES: 'publish_advisories',
  VIEW_CONTENT: 'view_content',
  MANAGE_CONTENT: 'manage_content',
  VIEW_ACTIVITY: 'view_activity',
});

export const VALID_STAFF_PERMISSIONS = Object.freeze(Object.values(STAFF_PERMISSIONS));

export const DEFAULT_STAFF_PERMISSIONS = Object.freeze([
  STAFF_PERMISSIONS.VIEW_DASHBOARD,
  STAFF_PERMISSIONS.VIEW_PROVIDER_STATUS,
  STAFF_PERMISSIONS.REVIEW_ISSUES,
  STAFF_PERMISSIONS.VIEW_FEEDBACK,
  STAFF_PERMISSIONS.MANAGE_FEEDBACK,
  STAFF_PERMISSIONS.VIEW_ADVISORIES,
  STAFF_PERMISSIONS.DRAFT_ADVISORIES,
  STAFF_PERMISSIONS.VIEW_CONTENT,
  STAFF_PERMISSIONS.MANAGE_CONTENT,
  STAFF_PERMISSIONS.VIEW_ACTIVITY,
]);

export function sanitizeStaffPermissions(permissions = []) {
  if (!Array.isArray(permissions)) return [];
  const allowed = new Set(VALID_STAFF_PERMISSIONS);
  return [...new Set(permissions.filter((p) => typeof p === 'string' && allowed.has(p)))];
}
