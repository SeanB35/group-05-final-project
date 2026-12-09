import { Link, NavLink, Outlet } from 'react-router-dom';
import { logout } from '../api/client';
import { useSession } from '../api/useSession';

// Top bar with the logo, page links and who is logged in.
export function TopBar({ guest = false }: { guest?: boolean }) {
  const session = useSession();
  const navClass = ({ isActive }: { isActive: boolean }) => (isActive ? 'active' : undefined);

  return (
    <>
      <header className="topbar">
        <Link className="brand" to={guest ? '/login' : '/'}>
          <img src="/img/otter-logo.png" alt="" />
          OtterSync
        </Link>
        {guest ? (
          <nav>
            <NavLink to="/about" className={navClass}>About</NavLink>
          </nav>
        ) : (
          <nav>
            <NavLink to="/" end className={navClass}>Home</NavLink>
            <NavLink to="/groups" className={navClass}>Groups</NavLink>
            <NavLink to="/schedule" className={navClass}>My Schedule</NavLink>
            <NavLink to="/account" className={navClass}>Account</NavLink>
            <NavLink to="/about" className={navClass}>About</NavLink>
          </nav>
        )}
        {!guest && session && (
          <div className="user-box">
            <Link to="/account">{session.user.name || session.user.email}</Link>
            <button type="button" className="btn btn-light" onClick={() => logout()}>
              Log out
            </button>
          </div>
        )}
      </header>
    </>
  );
}

// Every logged-in page: top bar, then the page itself.
export function Layout() {
  return (
    <>
      <TopBar />
      <main className="page">
        <Outlet />
      </main>
    </>
  );
}
