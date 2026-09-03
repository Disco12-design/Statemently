import { useState } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { toast } from 'react-toastify'
import dashboardIcon from '../../assets/dashboard.png'
import historyIcon from '../../assets/history.png'
import statementIcon from '../../assets/statement.png'
import exportIcon from '../../assets/logout.png'

const navigation = [
  { to: '/dashboard', label: 'Dashboard', icon: dashboardIcon },
  { to: '/reader', label: 'Statements', icon: statementIcon },
  { to: '/history', label: 'History', icon: historyIcon },
]

function Header({ onLogout }) {
  const [isOpen, setIsOpen] = useState(false)
  const navigate = useNavigate()

  const handleLogout = async () => {
    await onLogout()
    toast.info('You have been logged out.')
    navigate('/login')
  }

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur md:hidden">
      <div className="flex h-16 items-center justify-between px-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label="Toggle navigation"
            aria-expanded={isOpen}
            className="flex size-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700 transition hover:bg-slate-100"
          >
            <span className="space-y-1.5">
              <span className="block h-0.5 w-5 rounded-full bg-current" />
              <span className="block h-0.5 w-5 rounded-full bg-current" />
              <span className="block h-0.5 w-5 rounded-full bg-current" />
            </span>
          </button>

          <div>
            <p className="text-[10px] font-medium uppercase tracking-[0.22em] text-slate-400">
              Banking
            </p>
            <h1 className="text-base font-semibold text-slate-900">Overview</h1>
          </div>
        </div>

        <button
          type="button"
          aria-label="Profile"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-sm font-medium text-slate-700"
        >
          <span className="flex size-7 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700">
            JD
          </span>
          <span className="hidden xs:inline">Profile</span>
        </button>
      </div>

      {isOpen && (
        <nav id="mobile-navigation" className="border-t border-slate-200 bg-white px-3 pb-3 pt-2">
          <ul className="space-y-1">
            {navigation.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  onClick={() => setIsOpen(false)}
                  className={({ isActive }) => `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <img src={item.icon} alt="" className="size-5 object-contain" />
                  {item.label}
                </NavLink>
              </li>
            ))}
            <li>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false)
                  handleLogout()
                }}
                className="flex w-full items-center gap-3 rounded-lg bg-red-100 px-3 py-2.5 text-sm font-medium text-slate-600 transition hover:bg-slate-200 hover:text-red-900"
              >
                <img src={exportIcon} alt="" className="size-5 object-contain" />
                Logout
              </button>
            </li>
          </ul>
        </nav>
      )}
    </header>
  )
}

export default Header
