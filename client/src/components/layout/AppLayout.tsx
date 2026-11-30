import React, { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  ClipboardList,
  Boxes,
  PackageSearch,
  Users,
  Sliders,
  Plus,
  ExternalLink,
  RotateCcw,
  ShieldAlert,
  ChevronDown,
  Menu,
  X,
  Sparkles,
} from 'lucide-react'
import { useApp, UserRole } from '../../context/AppContext'
import { Logo } from '../ui/Logo'
import { NewRepairModal } from '../modals/NewRepairModal'
import { ToastContainer } from '../ui/ToastContainer'

export function AppLayout() {
  const {
    currentUser,
    setCurrentUserRole,
    repairs,
    inventory,
    resetToDefaultData,
  } = useApp()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [isReportModalOpen, setIsReportModalOpen] = useState(false)
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false)
  const navigate = useNavigate()

  const openRepairsCount = repairs.filter(
    (r) => r.status !== 'Completed' && r.status !== 'Verified'
  ).length

  const lowStockCount = inventory.filter(
    (item) => item.quantity <= item.minThreshold
  ).length

  const handleRoleSelect = (role: UserRole) => {
    setCurrentUserRole(role)
    setRoleDropdownOpen(false)
  }

  const navLinks = [
    {
      to: '/app',
      label: 'Dashboard',
      icon: LayoutDashboard,
      end: true,
    },
    {
      to: '/app/repairs',
      label: 'Work Orders',
      icon: ClipboardList,
      badge: openRepairsCount > 0 ? String(openRepairsCount) : undefined,
      badgeColor: 'bg-teal-500 text-white',
    },
    {
      to: '/app/assets',
      label: 'Asset Register',
      icon: Boxes,
    },
    {
      to: '/app/inventory',
      label: 'Spare Parts',
      icon: PackageSearch,
      badge: lowStockCount > 0 ? `${lowStockCount} low` : undefined,
      badgeColor: 'bg-amber-500 text-white',
    },
    {
      to: '/app/technicians',
      label: 'Staff & Technicians',
      icon: Users,
    },
    {
      to: '/app/settings',
      label: 'Presenter Mode',
      icon: Sliders,
      badge: 'Demo',
      badgeColor: 'bg-indigo-600 text-white',
    },
  ]

  return (
    <div className="min-h-screen bg-porcelain flex flex-col font-sans">
      {/* Top Banner: Presenter Quick Navigation Bar */}
      <header className="sticky top-0 z-40 bg-ink-950 text-white border-b border-ink-800 shadow-sm">
        <div className="flex h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Left: Brand + Hamburger */}
          <div className="flex items-center gap-4">
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-2 text-white/70 hover:text-white rounded-lg hover:bg-ink-900"
              aria-label="Toggle navigation"
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>

            <Link to="/app" className="flex items-center gap-2.5">
              <Logo tone="light" />
              <div className="hidden lg:flex flex-col pl-3 border-l border-ink-800">
                <span className="text-xs font-semibold text-white tracking-wide">
                  St. Jude Academy
                </span>
                <span className="text-[10px] text-teal-400 font-mono">
                  Maintenance Operations System
                </span>
              </div>
            </Link>
          </div>

          {/* Center / Right: Role Switcher & Actions */}
          <div className="flex items-center gap-3">
            {/* Live Role Switcher (Crucial for Demo/Presentation) */}
            <div className="relative">
              <button
                onClick={() => setRoleDropdownOpen(!roleDropdownOpen)}
                className="flex items-center gap-2 rounded-full border border-teal-500/40 bg-ink-900 px-3 py-1.5 text-xs text-white hover:border-teal-400 transition-colors shadow-xs"
                title="Switch demonstration view role"
              >
                <span className="inline-block h-2 w-2 rounded-full bg-teal-400 animate-pulse" />
                <span className="hidden sm:inline text-white/60">Demo Persona:</span>
                <span className="font-semibold text-teal-300">
                  {currentUser.role === 'admin' && '👑 Admin (Facilities Dir.)'}
                  {currentUser.role === 'technician' && '🔧 Technician (Field Lead)'}
                  {currentUser.role === 'staff' && '🎓 Staff / Teacher'}
                </span>
                <ChevronDown size={13} className="text-white/60" />
              </button>

              {roleDropdownOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl bg-ink-900 border border-ink-700 shadow-2xl py-2 z-50 text-xs">
                  <div className="px-3 py-2 border-b border-ink-800 text-[11px] font-semibold text-white/50 uppercase tracking-wider flex items-center gap-1.5">
                    <Sparkles size={12} className="text-teal-400" /> Switch Presentation Perspective:
                  </div>
                  <button
                    onClick={() => handleRoleSelect('admin')}
                    className={`w-full text-left px-3 py-2.5 hover:bg-ink-800 flex items-start gap-2.5 transition-colors ${
                      currentUser.role === 'admin' ? 'bg-ink-800/80 text-teal-300 font-semibold' : 'text-white/80'
                    }`}
                  >
                    <span className="text-base">👑</span>
                    <div>
                      <div className="text-xs font-medium">Administrator (Facilities Dir.)</div>
                      <div className="text-[10px] text-white/50">Full triage, asset register, analytics & assignments</div>
                    </div>
                  </button>
                  <button
                    onClick={() => handleRoleSelect('technician')}
                    className={`w-full text-left px-3 py-2.5 hover:bg-ink-800 flex items-start gap-2.5 transition-colors ${
                      currentUser.role === 'technician' ? 'bg-ink-800/80 text-teal-300 font-semibold' : 'text-white/80'
                    }`}
                  >
                    <span className="text-base">🔧</span>
                    <div>
                      <div className="text-xs font-medium">Field Technician (Alex Rivera)</div>
                      <div className="text-[10px] text-white/50">Assigned work orders, status advance, part usage</div>
                    </div>
                  </button>
                  <button
                    onClick={() => handleRoleSelect('staff')}
                    className={`w-full text-left px-3 py-2.5 hover:bg-ink-800 flex items-start gap-2.5 transition-colors ${
                      currentUser.role === 'staff' ? 'bg-ink-800/80 text-teal-300 font-semibold' : 'text-white/80'
                    }`}
                  >
                    <span className="text-base">🎓</span>
                    <div>
                      <div className="text-xs font-medium">Staff / Teacher (Sarah Jenkins)</div>
                      <div className="text-[10px] text-white/50">Rapid fault reporting, classroom repair status tracking</div>
                    </div>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Report Fault Button */}
            <button
              onClick={() => setIsReportModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-teal-600 transition-colors"
            >
              <Plus size={15} />
              <span>Report Fault</span>
            </button>

            {/* Reset Demo Data Pill */}
            <button
              onClick={resetToDefaultData}
              title="Reset sample data for presentation"
              className="hidden sm:inline-flex items-center gap-1 text-[11px] text-white/60 hover:text-white border border-ink-800 rounded-lg px-2.5 py-1.5 hover:bg-ink-900 transition-colors"
            >
              <RotateCcw size={12} />
              <span>Reset Demo</span>
            </button>

            {/* Public Page Link */}
            <Link
              to="/"
              className="text-white/60 hover:text-white p-1.5 rounded-md hover:bg-ink-900 transition-colors"
              title="View Public Landing Page"
            >
              <ExternalLink size={16} />
            </Link>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Desktop Sidebar Navigation */}
        <aside className="hidden md:flex flex-col w-64 bg-white border-r border-line p-4 justify-between shrink-0">
          <div className="space-y-6">
            {/* User Profile Mini Card */}
            <div className="rounded-xl border border-line bg-porcelain p-3 flex items-center gap-3">
              <div className="h-10 w-10 rounded-full bg-teal-600 text-white font-semibold flex items-center justify-center text-sm shadow-xs">
                {currentUser.avatar}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-ink-900 truncate">
                  {currentUser.name}
                </p>
                <p className="text-[11px] text-teal-700 font-medium truncate">
                  {currentUser.roleTitle}
                </p>
              </div>
            </div>

            {/* Navigation links */}
            <nav className="space-y-1">
              <p className="px-3 text-[10px] font-semibold text-muted/70 uppercase tracking-wider mb-2">
                Operations Menu
              </p>
              {navLinks.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-teal-50 text-teal-800 font-semibold'
                        : 'text-ink-800 hover:bg-porcelain hover:text-ink-900'
                    }`
                  }
                >
                  <div className="flex items-center gap-2.5">
                    <item.icon size={18} className="shrink-0 text-muted" />
                    <span>{item.label}</span>
                  </div>
                  {item.badge && (
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.badgeColor}`}
                    >
                      {item.badge}
                    </span>
                  )}
                </NavLink>
              ))}
            </nav>
          </div>

          {/* Sidebar Footer info */}
          <div className="rounded-xl border border-line bg-porcelain p-3 text-xs text-muted space-y-1">
            <div className="flex items-center gap-1.5 font-medium text-ink-900">
              <Sparkles size={14} className="text-teal-600" />
              <span>CampusFix v2.4</span>
            </div>
            <p className="text-[11px] leading-tight text-muted">
              Live School Facilities & Work Order Engine
            </p>
            <div className="pt-2 border-t border-line mt-2 flex justify-between text-[10px]">
              <span className="text-emerald-700 font-medium">● Local Live DB</span>
              <span className="text-muted">Port 5180</span>
            </div>
          </div>
        </aside>

        {/* Mobile Slide-down Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-x-0 top-16 bottom-0 z-30 bg-ink-950/70 backdrop-blur-xs flex flex-col">
            <div className="bg-white p-4 border-b border-line shadow-xl space-y-3">
              <nav className="space-y-1">
                {navLinks.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                        isActive
                          ? 'bg-teal-50 text-teal-800 font-semibold'
                          : 'text-ink-800 hover:bg-porcelain'
                      }`
                    }
                  >
                    <div className="flex items-center gap-2.5">
                      <item.icon size={18} />
                      <span>{item.label}</span>
                    </div>
                    {item.badge && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${item.badgeColor}`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                ))}
              </nav>
            </div>
            <div className="flex-1" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <Outlet />
        </main>
      </div>

      {/* Global Modals & Toast notifications */}
      <NewRepairModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
      />
      <ToastContainer />
    </div>
  )
}
