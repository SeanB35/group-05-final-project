import { Link, Route, Routes } from 'react-router-dom';
import { GuestOnly, RequireAuth } from './components/Guards';
import { Layout } from './components/Layout';
import { AccountPage } from './pages/AccountPage';
import { AboutPage } from './pages/AboutPage';
import { EventPage } from './pages/EventPage';
import { GroupPage } from './pages/GroupPage';
import { GroupsPage } from './pages/GroupsPage';
import { HomePage } from './pages/HomePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { SchedulePage } from './pages/SchedulePage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
      <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
      <Route path="/about" element={<AboutPage />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route path="/" element={<HomePage />} />
        <Route path="/groups" element={<GroupsPage />} />
        <Route path="/groups/:id" element={<GroupPage />} />
        <Route path="/events/:id" element={<EventPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route
          path="*"
          element={
            <div className="empty">
              That page doesn't exist. <Link to="/">Go home</Link>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
