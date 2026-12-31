// Leads: the choices the server and the screens share.
/** [key, one person, several, what a matching post is called, colour] */
export const SIDES = [
  ['buy', 'Buyer', 'Buyers', 'sale', 'buyer'], ['rent', 'Tenant', 'Tenants', 'rent', 'tenant'], ['invest', 'Investor', 'Investors', 'sale', 'invest'],
  ['sell', 'Seller', 'Sellers', 'buy_requirement', 'sale'], ['let', 'Landlord', 'Landlords', 'rent_requirement', 'rent'],
];
export const sideOf = (key) => { const s = SIDES.find(([k]) => k === key) ?? SIDES[0]; return { key: s[0], one: s[1], many: s[2], lookingFor: s[3], hue: s[4] }; };
export const owns = (side) => side === 'sell' || side === 'let'; // they have a property, the others want one

export const STAGES = ['Generated', 'Contacted', 'Qualified', 'Site Visit', 'Booking', 'Closed', 'Drop'];
export const isOpen = (stage) => stage !== 'Closed' && stage !== 'Drop';
export const SOURCES = [['whatsapp', 'WhatsApp group'], ['referral', 'Referral or plus one'], ['call', 'Phone call'], ['walkin', 'Walk-in'], ['broker', 'Another broker'], ['portal', 'Property website'], ['ad', 'Advertisement'], ['other', 'Something else']];
export const DROP_REASONS = [['budget', 'Budget does not fit'], ['area', 'Wants another area'], ['later', 'Not now, maybe later'], ['elsewhere', 'Closed with someone else'], ['silent', 'Does not answer'], ['invalid', 'Wrong number or not a real lead'], ['duplicate', 'Same as another lead'], ['other', 'Another reason']];
export const TALKS = [['call', 'Phone call'], ['whatsapp', 'WhatsApp'], ['meeting', 'Meeting'], ['note', 'Note']];
export const VISIT_STATES = [['planned', 'Planned'], ['liked', 'Visited, liked it'], ['maybe', 'Visited, not sure'], ['disliked', 'Visited, not for them'], ['missed', 'Did not come'], ['cancelled', 'Cancelled']];
export const ACTIONS = ['Call', 'Send options', 'Follow up on WhatsApp', 'Meet', 'Site visit', 'Collect documents', 'Negotiate price', 'Ask who else they know'];
