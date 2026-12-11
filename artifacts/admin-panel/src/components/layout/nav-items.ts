import {
  LayoutDashboard, Users, Store, PackageSearch,
  UserSquare2, ReceiptText, ShoppingCart, Package,
  CreditCard, MessageSquare, Mail, Settings, BarChart3, Tags, Handshake,
  Sparkles, Target, MessageCircle, Banknote, Plug, ShieldCheck,
  Home, Boxes, Wallet, Megaphone, Wrench, UsersRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  title: string;
  href: string;
  icon: LucideIcon;
  /** The permission needed to open it. "super": super admins only. */
  perm: string;
};

export type NavGroup = {
  key: string;
  title: string;
  icon: LucideIcon;
  items: NavItem[];
};

// Related pages sit together. A person sees a group only if their role opens at least one page in it.
export const navGroups: NavGroup[] = [
  {
    key: "overview",
    title: "Overview",
    icon: Home,
    items: [
      { title: "Dashboard", href: "/", icon: LayoutDashboard, perm: "overview.view" },
      { title: "Statistics", href: "/statistics", icon: BarChart3, perm: "overview.view" },
    ],
  },
  {
    key: "customers",
    title: "Customers",
    icon: UsersRound,
    items: [
      { title: "Users", href: "/users", icon: Users, perm: "users.view" },
      { title: "Shops", href: "/shops", icon: Store, perm: "shops.view" },
      { title: "Shop categories", href: "/categories", icon: Tags, perm: "shops.view" },
      { title: "Attendants", href: "/attendants", icon: UserSquare2, perm: "attendants.view" },
    ],
  },
  {
    key: "trade",
    title: "Products & sales",
    icon: Boxes,
    items: [
      { title: "Products", href: "/products", icon: PackageSearch, perm: "products.view" },
      { title: "Sales", href: "/sales", icon: ReceiptText, perm: "sales.view" },
      { title: "Purchases", href: "/purchases", icon: ShoppingCart, perm: "sales.view" },
    ],
  },
  {
    key: "growth",
    title: "Partners & leads",
    icon: Handshake,
    items: [
      { title: "Partners", href: "/partners", icon: Handshake, perm: "partners.view" },
      { title: "Leads", href: "/leads", icon: Target, perm: "leads.view" },
    ],
  },
  {
    key: "billing",
    title: "Billing",
    icon: Wallet,
    items: [
      { title: "Packages", href: "/packages", icon: Package, perm: "packages.view" },
      { title: "Subscriptions", href: "/subscriptions", icon: CreditCard, perm: "subscriptions.view" },
      { title: "Payments", href: "/payments-received", icon: Banknote, perm: "payments.view" },
    ],
  },
  {
    key: "messaging",
    title: "Messaging",
    icon: Megaphone,
    items: [
      { title: "SMS", href: "/sms", icon: MessageSquare, perm: "messaging.view" },
      { title: "WhatsApp", href: "/whatsapp", icon: MessageCircle, perm: "messaging.view" },
      { title: "Email", href: "/email", icon: Mail, perm: "messaging.view" },
      { title: "AI insights", href: "/ai-logs", icon: Sparkles, perm: "insights.view" },
    ],
  },
  {
    key: "admin",
    title: "Admin",
    icon: Wrench,
    items: [
      { title: "Connected systems", href: "/connected-systems", icon: Plug, perm: "integrations.view" },
      { title: "Team", href: "/team", icon: ShieldCheck, perm: "super" },
      { title: "Settings", href: "/settings", icon: Settings, perm: "settings.view" },
    ],
  },
];

export const navItems: NavItem[] = navGroups.flatMap((group) => group.items);

/** The groups a person may see, each with only the pages they may open. */
export function visibleGroups(can: (permission: string) => boolean): NavGroup[] {
  return navGroups
    .map((group) => ({ ...group, items: group.items.filter((item) => can(item.perm)) }))
    .filter((group) => group.items.length > 0);
}

export function isNavActive(location: string, href: string): boolean {
  return location === href || (href !== "/" && location.startsWith(href));
}

export const primaryMobileHrefs = ["/", "/shops", "/users", "/subscriptions"];
