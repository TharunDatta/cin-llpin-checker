// MCA quarterly bulletin state abbreviations plus documented CIN aliases.
// Keep the raw code in each result; an older CIN may not reflect today's address.
export const STATES = Object.freeze({
  AN: 'Andaman and Nicobar Islands', AP: 'Andhra Pradesh', AR: 'Arunachal Pradesh',
  AS: 'Assam', BR: 'Bihar', CG: 'Chhattisgarh', CT: 'Chhattisgarh',
  DC: 'Delhi',
  CH: 'Chandigarh', DD: 'Daman and Diu', DH: 'Dadra and Nagar Haveli',
  DN: 'Dadra and Nagar Haveli', DL: 'Delhi', GA: 'Goa', GJ: 'Gujarat',
  HR: 'Haryana', HP: 'Himachal Pradesh', JK: 'Jammu and Kashmir', LH: 'Ladakh',
  JH: 'Jharkhand', KA: 'Karnataka', KL: 'Kerala', LD: 'Lakshadweep',
  MP: 'Madhya Pradesh', MH: 'Maharashtra', PN: 'Maharashtra',
  MR: 'Maharashtra', ME: 'Maharashtra',
  MN: 'Manipur', ML: 'Meghalaya', MZ: 'Mizoram', NL: 'Nagaland',
  OD: 'Odisha', OR: 'Odisha', PB: 'Punjab', PY: 'Puducherry',
  RJ: 'Rajasthan', SK: 'Sikkim', TN: 'Tamil Nadu', TZ: 'Tamil Nadu', TR: 'Tripura',
  TS: 'Telangana', TG: 'Telangana', UK: 'Uttarakhand', UR: 'Uttarakhand',
  UT: 'Uttarakhand', UP: 'Uttar Pradesh', UW: 'Uttar Pradesh', WB: 'West Bengal', WR: 'West Bengal'
});

// Ownership/type labels compiled from MCA metadata, FIU guidance and ASI manual.
// FLC has conflicting published expansions; see docs/research.md.
export const TYPES = Object.freeze({
  PLC: 'Public limited company',
  PTC: 'Private limited company',
  OPC: 'One person company',
  NPL: 'Not-for-profit / Section 8 company',
  GOI: 'Central government company',
  SGC: 'State government company',
  FTC: 'Foreign subsidiary (private limited)',
  FLC: 'Public limited company (FLC)',
  GAP: 'General association (public)',
  GAT: 'General association (private)',
  ULL: 'Unlimited liability company (public)',
  ULT: 'Unlimited liability company (private)'
});
