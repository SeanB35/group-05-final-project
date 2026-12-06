import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api/client';
import { Alert } from '../components/Bits';
import { GroupForm } from '../components/GroupForm';
import type { GroupSummary } from '../types';

// Every group you are in.
export function GroupsPage() {
  const navigate = useNavigate();
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [error, setError] = useState('');
  const [showNew, setShowNew] = useState(false);

  useEffect(() => {
    api<GroupSummary[]>('GET', '/groups').then(setGroups, (err) => setError(err.message));
  }, []);

  return (
    <>
      <div className="title-band">
        <div>
          <h1>Your groups</h1>
          <p>Pick a group to see its events and members.</p>
        </div>
        <button className="btn" onClick={() => setShowNew(true)}>+ New group</button>
      </div>
      <Alert message={error} />

      <div id="chooser-list" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {!groups && !error && <div className="empty">Loading...</div>}
        {groups?.length === 0 && <div className="empty">You're not in any groups yet. Make one to get started.</div>}
        {groups?.map((g) => (
          <Link key={g.id} to={`/groups/${g.id}`} className="group-pick">
            {g.name}
            <span className="small" style={{ fontWeight: 'normal', marginLeft: 10 }}>
              {g.membersLabel} · {g.role}
            </span>
          </Link>
        ))}
      </div>

      {showNew && (
        <GroupForm
          mode="create"
          onClose={() => setShowNew(false)}
          onSave={async (values) => {
            const g = await api<{ id: number }>('POST', '/groups', values);
            navigate(`/groups/${g.id}`);
          }}
        />
      )}
    </>
  );
}
