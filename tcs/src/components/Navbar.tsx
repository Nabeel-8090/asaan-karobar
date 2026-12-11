import { useState } from 'react';
import {
  LayoutDashboard,
  Menu,
  Package,
  Radar,
  Settings,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/shipments', label: 'Shipments', icon: Package },
  { to: '/tracking', label: 'Tracking', icon: Radar },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export default function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <header className="sticky top-0 z-30 border-b border-t-4 border-b-gray-200 border-t-[#D91F26] bg-white/95 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <Link to="/" className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#D91F26] text-white shadow-md shadow-red-600/20">
            <Truck className="h-5 w-5" />
          </span>
          <div className="leading-tight">
            <span className="block text-base font-extrabold uppercase tracking-wider">
              <span className="text-[#D91F26]">TCS</span>{' '}
              <span className="text-[#111827]">Courier</span>
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-[0.2em] text-gray-500">
              Express Dispatch
            </span>
          </div>
        </Link>

        <nav className="hidden items-center gap-2 md:flex" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition-all ${
                  isActive
                    ? 'bg-[#D91F26] text-white shadow-sm'
                    : 'text-gray-600 hover:bg-red-50 hover:text-[#D91F26]'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              {label}
            </NavLink>
          ))}
        </nav>

        <div className="hidden items-center gap-3 md:flex">
          <div className="flex items-center gap-2.5 rounded-full border border-gray-200 bg-gray-50 px-3.5 py-1.5">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-[#D91F26]">
              <ShieldCheck className="h-3.5 w-3.5" />
            </span>
            <div className="leading-none">
              <span className="block text-xs font-semibold text-[#111827]">Ops Admin</span>
              <span className="block text-[10px] text-gray-500">TCS Hub #01</span>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-gray-200 text-gray-700 hover:border-[#D91F26]/40 hover:text-[#D91F26] md:hidden"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-gray-200 bg-white px-4 py-4 md:hidden">
          <div className="flex flex-col gap-2">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-2xl px-4 py-3 text-sm font-medium ${
                    isActive
                      ? 'bg-[#D91F26] text-white'
                      : 'text-gray-700 hover:bg-red-50 hover:text-[#D91F26]'
                  }`
                }
              >
                <Icon className="h-4 w-4" />
                {label}
              </NavLink>
            ))}
          </div>
        </div>
      )}
    </header>
  );
}
