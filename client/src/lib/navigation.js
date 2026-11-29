import {
  Armchair, BedDouble, Building2, CalendarDays, Clock,
  FileText, Heart, Home, KeyRound, LayoutDashboard, MapPin, MessageSquare,
  Plus, Settings, ShieldCheck, Star, User, Users, Wallet, Wrench,
} from 'lucide-react';

export function isNavItemActive(to, end, location) {
  if (!to) return false;
  const [path, query] = String(to).split('?');
  const pathMatch = end
    ? location.pathname === path
    : location.pathname === path || location.pathname.startsWith(`${path}/`);
  if (!pathMatch || !query) return pathMatch;
  const params = new URLSearchParams(location.search);
  return query.split('&').every((part) => {
    const [key, value] = part.split('=');
    return params.get(key) === value;
  });
}

export function navChildren(item) {
  if (item.items) return item.items;
  if (item.sections) return item.sections.flatMap((section) => section.items);
  return [];
}

export function hasActiveNav(item, location) {
  if (item.to) return isNavItemActive(item.to, item.end, location);
  return navChildren(item).some((child) => hasActiveNav(child, location));
}

export const canManageListings = (user) =>
  Boolean(user && ['owner', 'agent', 'superadmin'].includes(user.role));

export const canListProperty = (user) =>
  Boolean(user && ['superadmin', 'owner'].includes(user.role));

export const listPropertyHref = (user) =>
  canListProperty(user) ? '/dashboard/properties/new' : '/register?role=owner';

export const MAIN_NAV = [
  { label: 'Home', to: '/', end: true, icon: Home },
  {
    label: 'Explore Properties',
    icon: Building2,
    sections: [
      {
        title: 'Browse by category',
        items: [
          { label: 'Residential Properties', to: '/properties?category=sale', icon: Home, description: 'Homes, apartments and plots' },
          { label: 'Commercial Properties', to: '/properties?category=commercial', icon: Building2, description: 'Offices, shops and land' },
        ],
      },
      {
        title: 'Popular property types',
        items: [
          { label: 'Apartments', to: '/properties?type=apartment', icon: Building2 },
          { label: 'Villas & Houses', to: '/properties?type=house', icon: Home },
          { label: 'Plots & Land', to: '/properties?type=plot', icon: MapPin },
        ],
      },
      {
        title: 'Discover',
        items: [
          { label: 'Featured Properties', to: '/properties?featured=true', icon: Star },
        ],
      },
    ],
  },
  {
    label: 'Rent',
    icon: KeyRound,
    items: [
      { label: 'Apartments for Rent', to: '/properties?category=rent&type=apartment', icon: Building2 },
      { label: 'Houses for Rent', to: '/properties?category=rent&type=house', icon: Home },
      { label: 'Villas for Rent', to: '/properties?category=rent&type=villa', icon: Home },
      { label: 'Commercial Rentals', to: '/properties?category=commercial', icon: Building2 },
      { label: 'Furnished Properties', to: '/properties?furnishing=fully_furnished', icon: Armchair },
      { label: 'Short-Term Rentals', to: '/properties?category=rent&q=short term', icon: Clock },
    ],
  },
  {
    label: 'Buy',
    icon: Wallet,
    items: [
      { label: 'Buy Apartments', to: '/properties?category=sale&type=apartment', icon: Building2 },
      { label: 'Buy Houses', to: '/properties?category=sale&type=house', icon: Home },
      { label: 'Buy Villas', to: '/properties?category=sale&type=villa', icon: Home },
      { label: 'Buy Commercial Properties', to: '/properties?category=commercial', icon: Building2 },
      { label: 'Buy Plots', to: '/properties?category=sale&type=plot', icon: MapPin },
    ],
  },
  {
    label: 'PG & Hostel',
    icon: BedDouble,
    items: [
      { label: 'Boys PG', to: '/pg?genderPolicy=boys', icon: Users },
      { label: 'Girls PG', to: '/pg?genderPolicy=girls', icon: Users },
      { label: 'Co-living Spaces', to: '/pg', icon: Building2 },
      { label: 'Single Sharing', to: '/pg?roomType=single', icon: BedDouble },
      { label: 'Double Sharing', to: '/pg?roomType=double', icon: BedDouble },
      { label: 'Nearby PG', to: '/pg', icon: MapPin, description: 'Filter by city or locality' },
    ],
  },
  { label: 'About Us', to: '/about', icon: Users },
  { label: 'Contact Us', to: '/contact', icon: MessageSquare },
];

function getServicesNav(user) {
  const role = user?.role;
  let title = 'Services';
  let items;

  if (canManageListings(user)) {
    title = canListProperty(user) ? 'Owner & admin tools' : 'Agent tools';
    items = [
      ...(canListProperty(user)
        ? [{ label: 'List Your Property', to: listPropertyHref(user), icon: Plus, description: 'Publish a verified listing' }]
        : []),
      { label: 'Property Management', to: '/dashboard/properties', icon: LayoutDashboard },
      { label: 'Rental Management', to: '/dashboard/rentals', icon: KeyRound },
      { label: 'Digital Rental Agreements', to: '/dashboard/agreements', icon: FileText },
      { label: 'Maintenance Services', to: '/dashboard/maintenance', icon: Wrench },
    ];
  } else if (role === 'customer') {
    title = 'Customer tools';
    items = [
      { label: 'My Rentals', to: '/dashboard/rentals', icon: Home },
      { label: 'My Agreements', to: '/dashboard/agreements', icon: FileText },
      { label: 'Maintenance Services', to: '/dashboard/maintenance', icon: Wrench },
    ];
  } else if (role === 'staff') {
    title = 'Staff tools';
    items = [
      { label: 'Work Orders', to: '/dashboard/maintenance', icon: Wrench },
    ];
  } else {
    title = 'Help';
    items = [];
  }

  return { label: 'Services', icon: ShieldCheck, sections: [{ title, items }] };
}

export function getDesktopNav(user) {
  const nav = [...MAIN_NAV];
  const aboutIndex = nav.findIndex((item) => item.label === 'About Us');
  nav.splice(aboutIndex, 0, getServicesNav(user));

  return nav.map((item) => {
    const children = navChildren(item).map((child) => {
      if (child.to === listPropertyHref(null) && canListProperty(user)) {
        return { ...child, to: listPropertyHref(user) };
      }
      if (child.to.startsWith('/dashboard/') && !user) {
        return { ...child, to: `/login?redirect=${encodeURIComponent(child.to)}` };
      }
      return child;
    });
    if (item.sections) {
      return {
        ...item,
        sections: item.sections.map((section) => ({
          ...section,
          items: children.filter((child) => section.items.some((source) => source.label === child.label)),
        })),
      };
    }
    if (!children.length) return item;
    return { ...item, items: children };
  });
}

const MOBILE_NAV_ITEMS = [
  ['Home', null],
  ['Explore Properties', [
    ['Residential Properties', 'Residential'],
    ['Commercial Properties', 'Commercial'],
    ['Apartments', 'Apartments'],
    ['Villas & Houses', 'Villas'],
    ['Plots & Land', 'Plots & Land'],
  ]],
  ['Rent', [
    ['Apartments for Rent', 'Apartments for Rent'],
    ['Houses for Rent', 'Houses for Rent'],
    ['Commercial Rentals', 'Commercial Rentals'],
  ]],
  ['Buy', [
    ['Buy Apartments', 'Apartments'],
    ['Buy Houses', 'Houses'],
    ['Buy Villas', 'Villas'],
    ['Buy Plots', 'Plots'],
  ]],
  ['PG & Hostel', null],
  ['Services', [
    ['Property Management', 'Property Management'],
    ['Rental Management', 'Rental Management'],
    ['Maintenance Services', 'Maintenance'],
  ]],
  ['About Us', null],
  ['Contact Us', null],
];

export function getMobileNav(user) {
  const desktopNav = getDesktopNav(user);
  const findChild = (parentLabel, childLabel) => {
    const parent = desktopNav.find((item) => item.label === parentLabel);
    return navChildren(parent).find((child) => child.label === childLabel);
  };
  const mobileChildrenFor = (label, children) => {
    if (label !== 'Services') return children;
    if (user?.role === 'customer') {
      return [
        ['My Rentals', 'My Rentals'],
        ['My Agreements', 'My Agreements'],
        ['Maintenance Services', 'Maintenance'],
      ];
    }
    if (user?.role === 'staff') {
      return [['Work Orders', 'Work Orders']];
    }
    return children;
  };

  return MOBILE_NAV_ITEMS.map(([label, children]) => {
    const desktopItem = desktopNav.find((item) => item.label === label);
    if (!children) return { ...desktopItem, items: undefined, sections: undefined };
    return {
      ...desktopItem,
      sections: undefined,
      items: mobileChildrenFor(label, children)
        .map(([sourceLabel, mobileLabel]) => {
          const child = findChild(label, sourceLabel);
          return child ? { ...child, label: mobileLabel } : null;
        })
        .filter(Boolean),
    };
  });
}

export const PROFILE_ITEMS = [
  { label: 'My Profile', to: '/dashboard/profile', icon: User },
  { label: 'My Properties', to: '/dashboard/properties', icon: Building2 },
  { label: 'My Bookings', to: '/dashboard/rentals', icon: KeyRound },
  { label: 'My Inquiries', to: '/dashboard/inquiries', icon: MessageSquare },
  { label: 'Saved Properties', to: '/dashboard/favorites', icon: Heart },
  { label: 'Notifications', to: '/dashboard/notifications', icon: CalendarDays },
  { label: 'Settings', to: '/dashboard/settings', icon: Settings },
];

export function getProfileItems(user) {
  if (!user) return [];
  const labels = canManageListings(user)
    ? ['My Profile', 'My Properties', 'My Inquiries', 'Saved Properties', 'Notifications', 'Settings']
    : user.role === 'customer'
      ? ['My Profile', 'My Bookings', 'My Inquiries', 'Saved Properties', 'Notifications', 'Settings']
      : user.role === 'staff'
        ? ['My Profile', 'Notifications', 'Settings']
        : ['My Profile', 'Notifications', 'Settings'];

  return labels.map((label) => {
    const item = PROFILE_ITEMS.find((entry) => entry.label === label);
    if (label === 'Settings' && user.role !== 'superadmin') {
      return { ...item, to: '/dashboard/profile' };
    }
    return item;
  });
}
