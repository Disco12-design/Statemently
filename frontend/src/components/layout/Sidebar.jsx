import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import dashboardIcon from '../../assets/dashboard.png'
import historyIcon from '../../assets/history.png'
import exportIcon from '../../assets/logout.png'
import file from '../../assets/paper.png'
import logoImage from '../../assets/converted_images.jpeg'

const navigation = [
  { to: '/dashboard', label: 'Dashboard', icon: dashboardIcon },
  { to: '/reader', label: 'Statements', icon: file },
  { to: '/history', label: 'History', icon: historyIcon },
]

// Sidebar component for navigation, includes mobile and desktop views
function Sidebar({ onLogout }) {
  const navigate = useNavigate()
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)

  const handleNavClick = () => {
    setIsMobileMenuOpen(false)
  }

  const handleLogout = async () => {
    await onLogout()
    toast.info('You have been logged out.')
    setIsMobileMenuOpen(false)
    navigate('/login')
  }

  return (
    <>
      {/* Mobile Top Bar - Only on small screens */}
      <div className="sticky top-0 z-40 md:hidden">

        <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 shadow-sm">
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label="Toggle navigation menu"
            aria-expanded={isMobileMenuOpen}
            className="flex size-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
          >
            <span className="space-y-1.5">
              <span className="block h-0.5 w-5 rounded-full bg-current" />
              <span className="block h-0.5 w-5 rounded-full bg-current" />
              <span className="block h-0.5 w-5 rounded-full bg-current" />
            </span>
          </button>

          <div className="flex items-center gap-2">
            <img
              src={logoImage}
              alt="Statemently logo"
              className="size-7 shrink-0 rounded-md object-cover"
            />
            <p className="text-sm font-semibold tracking-tight text-slate-800">Statemently-AVT</p>
          </div>

          {/* Balances the hamburger button so the title stays visually centered */}
          <div className="size-10" />
        </div>
      </div>

      {/* Dark Backdrop - Mobile only, appears when menu is open */}
      {isMobileMenuOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={() => setIsMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Navigation - Desktop (always visible) + Mobile (sliding drawer) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-[#F59E0B] bg-white transition-transform duration-300 ease-in-out md:sticky md:top-0 md:z-20 md:h-screen md:w-56 md:translate-x-0 ${
          isMobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {/* Drawer header - Mobile only: logo + title + close button, mirrors the top bar */}
        <div className="flex h-14 shrink-0 items-center justify-between border-b border-slate-100 px-5 md:hidden">
          <div className="flex items-center gap-2">
           
            <p className="text-sm font-semibold tracking-tight text-slate-800">Menu</p>
          </div>
          <button
            type="button"
            onClick={() => setIsMobileMenuOpen(false)}
            aria-label="Close navigation menu"
            className="flex size-8 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
          >
            {/* Close icon */}
            <svg className="size-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Sidebar header - Desktop/tablet only: logo + title, sits above the nav links */}
        <div className="hidden h-14 shrink-0 items-center gap-2 border-b border-slate-100 px-5 md:flex">
          <img
            src={logoImage}
            alt="Statemently logo"
            className="size-8 shrink-0 rounded-md object-cover"
          />
          <p className="text-sm font-semibold tracking-tight text-slate-800">Statemently-AVT</p>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 space-y-1.5 overflow-y-auto p-5" aria-label="Primary navigation">
          {navigation.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              onClick={handleNavClick}
              className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition md:py-2.5 ${
                isActive ? 'bg-red-50 text-[#A01A7D]' : 'text-[#A01A7D]/30 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <img src={item.icon} alt="" className="size-5 shrink-0 object-contain" />
              {item.label}
            </NavLink>
          ))}
        </nav>

        {/* Logout Button - now sits naturally at the bottom of the flex column */}
        <div className="shrink-0 border-t border-slate-100 p-5">
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Logout"
            className="flex w-full items-center gap-3 rounded-lg bg-red-600 px-3 py-3 text-sm font-medium text-white transition hover:bg-red-200 hover:text-red-900 md:py-2.5"
          >
            <img src={exportIcon} alt="" className="size-5 shrink-0 object-contain" />
            <span>Logout</span>
          </button>
        </div>
      </aside>
    </>
  )
}

export default Sidebar