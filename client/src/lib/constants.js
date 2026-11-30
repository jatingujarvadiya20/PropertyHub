import {
  LayoutDashboard, Building2, PlusCircle, Users, ClipboardCheck, FileText, Wallet,
  Wrench, MessageSquare, CalendarDays, BarChart3, Settings, ShieldCheck, Star,
  Heart, GitCompareArrows, User, Bell, Home, ListChecks, Sparkles, ScrollText, Globe2,
} from 'lucide-react';

export const ROLE_LABELS = {
  superadmin: 'Super Admin',
  owner: 'Owner',
  agent: 'Agent',
  customer: 'Customer',
  staff: 'Staff',
};

export const ROLE_DESCRIPTIONS = {
  superadmin: 'Platform operations, approvals, moderation and analytics.',
  owner: 'Portfolio, customers, rent collection and maintenance.',
  agent: 'Listings, leads, visits and brokerage tracking.',
  customer: 'Rent or buy, save, compare and apply for properties.',
  staff: 'Assigned work orders, schedules and completion updates.',
};

export const ROLE_OPTIONS = [
  { value: 'customer', label: 'Customer', description: 'Rent or buy, save and apply for properties', icon: Home },
  { value: 'owner', label: 'Owner', description: 'List and manage your properties', icon: Building2 },
  { value: 'agent', label: 'Agent', description: 'Manage listings and client leads', icon: Users },
];

export const NAV_SECTIONS = {
  superadmin: [
    { title: 'Platform', items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
      { label: 'Properties', to: '/dashboard/properties', icon: Building2 },
      { label: 'Approvals', to: '/dashboard/approvals', icon: ClipboardCheck },
      { label: 'Users', to: '/dashboard/users', icon: Users },
      { label: 'Google import', to: '/dashboard/google-import', icon: Globe2 },
    ] },
    { title: 'Operations', items: [
      { label: 'Rentals', to: '/dashboard/rentals', icon: ScrollText },
      { label: 'Payments', to: '/dashboard/payments', icon: Wallet },
      { label: 'Maintenance', to: '/dashboard/maintenance', icon: Wrench },
      { label: 'Leads', to: '/dashboard/inquiries', icon: MessageSquare },
      { label: 'Visits', to: '/dashboard/appointments', icon: CalendarDays },
      { label: 'Reviews', to: '/dashboard/reviews', icon: Star },
    ] },
    { title: 'Insights', items: [
      { label: 'Reports', to: '/dashboard/reports', icon: BarChart3 },
      { label: 'Audit logs', to: '/dashboard/audit-logs', icon: ListChecks },
      { label: 'Settings', to: '/dashboard/settings', icon: Settings },
    ] },
  ],
  owner: [
    { title: 'Portfolio', items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
      { label: 'My properties', to: '/dashboard/properties', icon: Building2 },
      { label: 'Add property', to: '/dashboard/properties/new', icon: PlusCircle },
      { label: 'Applications', to: '/dashboard/applications', icon: ClipboardCheck },
    ] },
    { title: 'Rentals', items: [
      { label: 'Leases & customers', to: '/dashboard/rentals', icon: ScrollText },
      { label: 'Agreements', to: '/dashboard/agreements', icon: FileText },
      { label: 'Payments', to: '/dashboard/payments', icon: Wallet },
      { label: 'Maintenance', to: '/dashboard/maintenance', icon: Wrench },
    ] },
    { title: 'Growth', items: [
      { label: 'Leads', to: '/dashboard/inquiries', icon: MessageSquare },
      { label: 'Visits', to: '/dashboard/appointments', icon: CalendarDays },
      { label: 'Reports', to: '/dashboard/reports', icon: BarChart3 },
    ] },
  ],
  agent: [
    { title: 'Workspace', items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
      { label: 'Assigned properties', to: '/dashboard/properties', icon: Building2 },
      { label: 'Add listing', to: '/dashboard/properties/new', icon: PlusCircle },
      { label: 'Leads', to: '/dashboard/inquiries', icon: MessageSquare },
    ] },
    { title: 'Deals', items: [
      { label: 'Visits', to: '/dashboard/appointments', icon: CalendarDays },
      { label: 'Applications', to: '/dashboard/applications', icon: ClipboardCheck },
      { label: 'Rentals', to: '/dashboard/rentals', icon: ScrollText },
      { label: 'Brokerage payouts', to: '/dashboard/payments', icon: Wallet },
      { label: 'Reports', to: '/dashboard/reports', icon: BarChart3 },
    ] },
  ],
  customer: [
    { title: 'Discover', items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
      { label: 'Browse properties', to: '/properties', icon: Building2 },
      { label: 'Saved homes', to: '/dashboard/favorites', icon: Heart },
      { label: 'Compare', to: '/compare', icon: GitCompareArrows },
      { label: 'AI assistant', to: '/dashboard/assistant', icon: Sparkles },
    ] },
    { title: 'My home', items: [
      { label: 'My rental', to: '/dashboard/rentals', icon: Home },
      { label: 'Payments', to: '/dashboard/payments', icon: Wallet },
      { label: 'Agreement', to: '/dashboard/agreements', icon: FileText },
      { label: 'Maintenance', to: '/dashboard/maintenance', icon: Wrench },
    ] },
    { title: 'Activity', items: [
      { label: 'Applications', to: '/dashboard/applications', icon: ClipboardCheck },
      { label: 'My inquiries', to: '/dashboard/inquiries', icon: MessageSquare },
      { label: 'Visits', to: '/dashboard/appointments', icon: CalendarDays },
    ] },
  ],
  staff: [
    { title: 'Field work', items: [
      { label: 'Overview', to: '/dashboard', icon: LayoutDashboard, end: true },
      { label: 'Work orders', to: '/dashboard/maintenance', icon: Wrench },
      { label: 'Completed jobs', to: '/dashboard/maintenance?status=completed', icon: ListChecks },
    ] },
  ],
};

export const ACCOUNT_NAV = [
  { label: 'Messages', to: '/dashboard/messages', icon: MessageSquare },
  { label: 'Notifications', to: '/dashboard/notifications', icon: Bell },
  { label: 'Profile & documents', to: '/dashboard/profile', icon: User },
];

export const AMENITIES = [
  'Swimming Pool', 'Gymnasium', '24x7 Security', 'Covered Parking', 'Power Backup',
  'Landscaped Garden', 'Clubhouse', "Children's Play Area", 'High-speed Lift', 'Air Conditioning',
  'Modular Kitchen', 'Pet Friendly', 'CCTV Surveillance', 'Rainwater Harvesting',
  'Visitor Parking', 'Wi-Fi Ready', 'Central Air Conditioning', 'High-speed Internet',
  'Conference Room', 'Cafeteria', 'Fire Safety', 'Street Frontage', 'Customer Parking',
  'Water Connection', 'Electricity Connection', 'Gated Community', 'Internal Roads',
];

/** Indian states and union territories used by listing and PG filters. */
export const STATES_AND_UTS = [
  'Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Goa', 'Gujarat',
  'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan',
  'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal',
  'Andaman and Nicobar Islands', 'Chandigarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Jammu and Kashmir', 'Ladakh', 'Lakshadweep', 'Puducherry',
];

/** [city, state, latitude, longitude] for nationwide search and map centring. */
export const INDIA_CITIES = [
  ['Visakhapatnam', 'Andhra Pradesh', 17.6868, 83.2185], ['Vijayawada', 'Andhra Pradesh', 16.5062, 80.648],
  ['Itanagar', 'Arunachal Pradesh', 27.0844, 93.6053], ['Guwahati', 'Assam', 26.1445, 91.7362],
  ['Patna', 'Bihar', 25.5941, 85.1376], ['Raipur', 'Chhattisgarh', 21.2514, 81.6296],
  ['Panaji', 'Goa', 15.4909, 73.8278], ['Ahmedabad', 'Gujarat', 23.0225, 72.5714],
  ['Surat', 'Gujarat', 21.1702, 72.8311], ['Vadodara', 'Gujarat', 22.3072, 73.1812],
  ['Rajkot', 'Gujarat', 22.3039, 70.8022], ['Gandhinagar', 'Gujarat', 23.2156, 72.6794],
  ['Jamnagar', 'Gujarat', 22.4707, 70.0697], ['Gurugram', 'Haryana', 28.4595, 77.0266],
  ['Faridabad', 'Haryana', 28.4089, 77.3178], ['Shimla', 'Himachal Pradesh', 31.1048, 77.1734],
  ['Ranchi', 'Jharkhand', 23.3441, 85.3096], ['Bengaluru', 'Karnataka', 12.9716, 77.5946],
  ['Mysuru', 'Karnataka', 12.2958, 76.6394], ['Kochi', 'Kerala', 9.9312, 76.2673],
  ['Thiruvananthapuram', 'Kerala', 8.5241, 76.9366], ['Indore', 'Madhya Pradesh', 22.7196, 75.8577],
  ['Bhopal', 'Madhya Pradesh', 23.2599, 77.4126], ['Mumbai', 'Maharashtra', 19.076, 72.8777],
  ['Pune', 'Maharashtra', 18.5204, 73.8567], ['Nagpur', 'Maharashtra', 21.1458, 79.0882],
  ['Imphal', 'Manipur', 24.6637, 93.9063], ['Shillong', 'Meghalaya', 25.467, 91.3662],
  ['Aizawl', 'Mizoram', 23.7275, 92.7176], ['Kohima', 'Nagaland', 25.6751, 94.1086],
  ['Bhubaneswar', 'Odisha', 20.9517, 85.0985], ['Ludhiana', 'Punjab', 30.901, 75.8573],
  ['Amritsar', 'Punjab', 31.634, 74.8723], ['Jaipur', 'Rajasthan', 26.9124, 75.7873],
  ['Jodhpur', 'Rajasthan', 26.2389, 73.0243], ['Gangtok', 'Sikkim', 27.3389, 88.6065],
  ['Chennai', 'Tamil Nadu', 13.0827, 80.2707], ['Coimbatore', 'Tamil Nadu', 11.0168, 76.9558],
  ['Hyderabad', 'Telangana', 17.385, 78.4867], ['Agartala', 'Tripura', 23.9408, 91.9882],
  ['Lucknow', 'Uttar Pradesh', 26.8467, 80.9462], ['Noida', 'Uttar Pradesh', 28.5355, 77.391],
  ['Varanasi', 'Uttar Pradesh', 25.3176, 82.9739], ['Dehradun', 'Uttarakhand', 30.3165, 78.0322],
  ['Kolkata', 'West Bengal', 22.5726, 88.3639], ['Port Blair', 'Andaman and Nicobar Islands', 11.7401, 92.6586],
  ['Chandigarh', 'Chandigarh', 30.7333, 76.7794], ['Daman', 'Dadra and Nagar Haveli and Daman and Diu', 20.3974, 72.8328],
  ['New Delhi', 'Delhi', 28.6139, 77.209], ['Delhi', 'Delhi', 28.6139, 77.209],
  ['Srinagar', 'Jammu and Kashmir', 34.084, 74.7896], ['Jammu', 'Jammu and Kashmir', 32.7266, 74.857],
  ['Leh', 'Ladakh', 34.1526, 77.5771], ['Kavaratti', 'Lakshadweep', 10.5667, 72.6347],
  ['Puducherry', 'Puducherry', 11.9416, 79.8083],
];

export const CITIES = INDIA_CITIES.map(([city]) => city);
export const CITY_CENTERS = Object.fromEntries(INDIA_CITIES.map(([city, , lat, lng]) => [city, [lat, lng]]));

/** Default radius used when the browser detects the visitor's location. */
export const NEARBY_RADIUS_KM = 25;

/** Returns the closest catalog city to a detected latitude/longitude. */
export function nearestCity(lat, lng) {
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lng))) return null;
  const toRad = (value) => (Number(value) * Math.PI) / 180;
  let best = null;
  for (const [city, state, cityLat, cityLng] of INDIA_CITIES) {
    const dLat = toRad(cityLat) - toRad(lat);
    const dLng = toRad(cityLng) - toRad(lng);
    const a = Math.sin(dLat / 2) ** 2
      + Math.cos(toRad(lat)) * Math.cos(toRad(cityLat)) * Math.sin(dLng / 2) ** 2;
    const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    if (!best || distanceKm < best.distanceKm) best = { city, state, distanceKm: Math.round(distanceKm) };
  }
  return best;
}

export const PROPERTY_TYPES = [
  { value: 'apartment', label: 'Apartment' },
  { value: 'house', label: 'House' },
  { value: 'villa', label: 'Villa' },
  { value: 'bungalow', label: 'Bungalow' },
  { value: 'plot', label: 'Plot' },
  { value: 'office', label: 'Office' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'pg', label: 'PG / Co-living' },
];

export const CATEGORIES = [
  { value: 'sale', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
  { value: 'commercial', label: 'Commercial' },
];

export const CATEGORY_TABS = [
  { value: '', label: 'All' },
  { value: 'sale', label: 'Buy' },
  { value: 'rent', label: 'Rent' },
  { value: 'pg', label: 'PG' },
  { value: 'commercial', label: 'Commercial' },
];

export const FURNISHING_OPTIONS = [
  { value: 'unfurnished', label: 'Unfurnished' },
  { value: 'semi_furnished', label: 'Semi furnished' },
  { value: 'fully_furnished', label: 'Fully furnished' },
];

export const PG_ROOM_TYPES = [
  { value: 'single', label: 'Single room' },
  { value: 'double', label: '2-sharing' },
  { value: 'triple', label: '3-sharing' },
  { value: 'dormitory', label: 'Dormitory bed' },
];

export const PG_GENDERS = [
  { value: 'boys', label: 'Boys' },
  { value: 'girls', label: 'Girls' },
  { value: 'coed', label: 'Co-ed' },
  { value: 'unisex', label: 'Unisex' },
];

export const PG_FOOD = [
  { value: 'veg', label: 'Vegetarian' },
  { value: 'nonveg', label: 'Non-veg' },
  { value: 'both', label: 'Veg + Non-veg' },
  { value: 'none', label: 'No food' },
];

export const PG_AUDIENCES = [
  { value: 'student', label: 'Students' },
  { value: 'worker', label: 'Working professionals' },
  { value: 'employee', label: 'Employees' },
];

export const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

export const MAINTENANCE_CATEGORIES = [
  'plumbing', 'electrical', 'appliance', 'structural', 'cleaning', 'hvac', 'pest_control', 'other',
];

export const PAYMENT_TYPE_LABELS = {
  rent: 'Rent',
  security_deposit: 'Security deposit',
  booking: 'Booking',
  purchase_installment: 'Purchase installment',
  service_charge: 'Service charge',
  late_fee: 'Late fee',
  maintenance: 'Maintenance',
  other: 'Other',
};

export const DEMO_ACCOUNTS = [
  { role: 'Super Admin', email: 'admin@propertyhub.dev' },
  { role: 'Owner', email: 'owner@propertyhub.dev' },
  { role: 'Agent', email: 'agent@propertyhub.dev' },
  { role: 'Customer', email: 'customer@propertyhub.dev' },
  { role: 'Staff', email: 'staff@propertyhub.dev' },
];

export const DEMO_PASSWORD = 'PropertyHub@123';


