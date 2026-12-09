import { Link } from 'react-router-dom';
import { TopBar } from '../components/Layout';
import { useSession } from '../api/useSession';

export function AboutPage() {
  const session = useSession();

  return (
    <>
      <TopBar guest={!session} />
      <main className="page">
        <section className="title-band">
          <div>
            <h1>About OtterSync</h1>
            <p>Find a time that works for the whole raft.</p>
          </div>
        </section>

        <div className="two-col">
          <section className="box">
            <h2>Make plans without the group chat chaos</h2>
            <p>
              OtterSync helps friends and groups find time to get together.
              Share when you are free, compare everyone&apos;s schedules, and
              organize events in one place.
            </p>
            <p className="small">
              Create groups, keep a usual weekly schedule, and respond to event
              invitations as plans come together.
            </p>
          </section>

          <section className="box-sea">
            <h2>Get started</h2>
            <p>Bring your group together and find your next free afternoon.</p>
            {session ? (
              <Link className="btn btn-light" to="/groups">
                Explore your groups
              </Link>
            ) : (
              <div className="row">
                <Link className="btn" to="/register">
                  Create an account
                </Link>
                <Link className="btn btn-light" to="/login">
                  Log in
                </Link>
              </div>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
