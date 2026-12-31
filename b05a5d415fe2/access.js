// Who may see and do what. The server and the screens read the same table, so they cannot disagree.

/** [key, name, what it is for], highest first. */
export const ROLES = [
  ['superadmin', 'Superadmin', 'Everything, always. Manages admins.'],
  ['admin', 'Admin', 'Runs the team: people, WhatsApp, and erasing for good.'],
  ['manager', 'Manager', 'Assigns work, edits profiles, exports, and manages everyone\'s WhatsApp.'],
  ['team', 'Team', 'Works on listings and leads: adds, checks and moves them. Can link their own WhatsApp.'],
  ['viewer', 'Viewer', 'Looks at listings, but changes nothing and sees no customers. Can link their own WhatsApp.'],
];
const RANK = { viewer: 0, team: 1, manager: 2, admin: 3, superadmin: 4 };
export const roleName = (role) => ROLES.find(([k]) => k === role)?.[1] ?? role;

export const SCREENS = [
  ['listings', 'Listings'], ['requirements', 'Requirements'], ['investors', 'Investors'], ['leads', 'Leads and customers'], ['review', 'To check and Set aside'],
  ['profiles', 'Profiles'], ['deleted', 'Deleted'], ['activity', 'Activity'],
];
export const ACTIONS = [
  ['edit', 'Add, correct and move listings'], ['remove', 'Delete listings'], ['assign', 'Assign listings to people'], ['export', 'Download CSV'], ['import', 'Bring in Excel and CSV files'], ['money', 'Change the brokerage rules'], ['leads_edit', 'Add leads and move them'],
  ['profiles_edit', 'Create and change profiles'], ['whatsapp_own', 'Link their own WhatsApp and choose its groups'], ['whatsapp', 'Manage everyone\'s WhatsApp'], ['users', 'Manage people and roles'], ['erase', 'Erase deleted listings for good'],
];
export const PERMISSIONS = [...SCREENS, ...ACTIONS].map(([k]) => k);

const VIEWER = ['listings', 'requirements', 'investors', 'profiles', 'whatsapp_own']; // everyone may link their own number
const TEAM = [...VIEWER, 'review', 'edit', 'remove', 'leads', 'leads_edit'];
const MANAGER = [...TEAM, 'deleted', 'activity', 'assign', 'export', 'import', 'money', 'profiles_edit', 'whatsapp'];
const DEFAULTS = { viewer: VIEWER, team: TEAM, manager: MANAGER, admin: PERMISSIONS, superadmin: PERMISSIONS };

/** What a person may do: their role, with their own exceptions on top. Nothing can be taken from a superadmin. */
export function permissionsOf(role, exceptions = {}) {
  const base = DEFAULTS[role] ?? [];
  return role === 'superadmin' ? [...PERMISSIONS] : PERMISSIONS.filter((p) => exceptions[p] ?? base.includes(p));
}
/** Only the answers that differ from the role, so a later change to a role still reaches everyone. */
export const exceptionsOf = (role, allowed) => Object.fromEntries(PERMISSIONS.filter((p) => allowed.includes(p) !== DEFAULTS[role].includes(p)).map((p) => [p, allowed.includes(p)]));
/** People manage those below them. Only a superadmin manages admins and other superadmins. */
export const outranks = (role, other) => role === 'superadmin' || RANK[role] > RANK[other];
