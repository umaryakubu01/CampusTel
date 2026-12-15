import { useEffect, useState } from 'react';
import { CalendarDays, RefreshCw } from 'lucide-react';
import { academicSettings } from '../../services/phase2Service';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import './phase2.css';
export default function AcademicSettingsPage() {
  const [current, setCurrent] = useState(null);
  const [session, setSession] = useState('');
  const [semester, setSemester] = useState('first');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    academicSettings.get(controller.signal).then(data => { if (!controller.signal.aborted) {
      setCurrent(data); setSession(data?.currentAcademicSession || ''); setSemester(data?.currentSemester || 'first');
    } }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [attempt]);
  const save = async () => {
    setBusy(true); setError(''); setSuccess('');
    try {
      const result = await academicSettings.update({ currentAcademicSession: session.trim(), currentSemester: semester });
      setCurrent(result.data); setConfirm(false); setSuccess('Academic settings updated.');
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  return <div className="phase2-page"><div className="page-heading"><h1>Academic settings</h1><p>One institution-wide session and semester, configured centrally.</p></div>
    {loading ? <Loading label="Loading academic settings…" /> : <section className="phase2-panel">
      <h2><CalendarDays size={20} /> Current configuration</h2>
      <p className="phase2-context">{current ? `${current.currentAcademicSession} · ${current.currentSemester} semester` : 'No academic session is configured yet.'}</p>
      <form className="phase2-form" onSubmit={event => { event.preventDefault(); setConfirm(true); setError(''); }}>
        <label>Academic session <input required value={session} placeholder="2026/2027" pattern="[0-9]{4}/[0-9]{4}" onChange={event => { setSession(event.target.value); setConfirm(false); }} /></label>
        <label>Semester <select value={semester} onChange={event => { setSemester(event.target.value); setConfirm(false); }}>
          <option value="first">First</option><option value="second">Second</option></select></label>
        <div className="phase2-actions phase2-full"><Button type="submit">Review changes</Button>
          <Button type="button" variant="secondary" onClick={() => setAttempt(value => value + 1)}><RefreshCw size={15} />Reload</Button></div>
      </form>
      {confirm && <div className="phase2-confirm" role="group" aria-label="Confirm academic settings">
        <p>Apply <strong>{session}</strong>, <strong>{semester} semester</strong> for the whole institution?</p>
        <div className="phase2-actions"><Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Confirm and save'}</Button>
          <Button variant="secondary" onClick={() => setConfirm(false)}>Cancel</Button></div></div>}
      {success && <p role="status" className="phase2-success">{success}</p>}
      {error && <p role="alert" className="phase2-error">{error}</p>}
    </section>}
  </div>;
}
