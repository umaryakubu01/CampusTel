import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, RefreshCw } from 'lucide-react';
import Loading from '../common/Loading';
import StatusBadge from '../common/StatusBadge';
import DateCell from '../common/DateCell';
import Button from '../common/Button';
import { useAuth } from '../../context/AuthContext';
import { referIncident } from '../../services/incidentService';
import './management.css';

export default function RecordDetails({ resource }) {
  const { admin } = useAuth();
  const { id } = useParams();
  const location = useLocation();
  const from = location.state?.from;
  const backPath = from === resource.path || from?.startsWith(resource.path + '?') ? from : resource.path;
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState('');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [saveError, setSaveError] = useState('');
  const medicalRecord = resource.path === '/incidents' && record?.domain === 'medical';
  const confidential = medicalRecord && admin?.role !== 'medical_admin';
  const canUpdate = resource.path !== '/incidents' || (medicalRecord
    ? admin?.role === 'medical_admin' : ['super_admin', 'security_admin'].includes(admin?.role));
  const canRefer = resource.path === '/incidents' && (medicalRecord ? admin?.role === 'medical_admin' : admin?.role === 'security_admin');
  const submitting = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSuccess('');
    setSaveError('');
    resource.get(id, controller.signal)
      .then(result => {
        if (!controller.signal.aborted) {
          setRecord(result.data);
          setStatus(result.data.status);
          setNote(result.data.adminNote || '');
        }
      })
      .catch(failure => { if (!controller.signal.aborted) setError(failure); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, resource, attempt]);
  const submit = async event => {
    event.preventDefault();
    if (submitting.current) return;
    setSaveError('');
    setSuccess('');
    if (!resource.statuses.some(([value]) => value === status) || note.length > 1000) {
      setSaveError('Choose a valid status and keep the note within 1,000 characters.');
      return;
    }
    if (record.status === status) { setSaveError('Choose a different status. Notes are saved with status changes.'); return; }
    submitting.current = true;
    setSaving(true);
    try {
      const result = await resource.update(id, { status, note });
      if (!active.current) return;
      // The PATCH response is the freshly saved MongoDB record.
      setRecord(result.data);
      setStatus(result.data.status);
      setNote(result.data.adminNote || '');
      setSuccess(result.changed === false ? 'Status unchanged. No changes made.' : 'Status updated successfully.');
    } catch (failure) {
      if (active.current) setSaveError(failure.message);
    } finally {
      submitting.current = false;
      if (active.current) setSaving(false);
    }
  };
  return <div className="management-page">
    <Link className="back-link" to={backPath}><ArrowLeft size={16} />Back to {resource.title.toLowerCase()}</Link>
    <div className="page-heading"><h1>{resource.singular} details</h1><p>Review the record and keep its progress up to date.</p></div>
    {loading ? <Loading label="Loading details…" /> : error ?
      <section className="error-card" role="alert"><h2>{error.status === 404 ? resource.notFound : 'Unable to load details.'}</h2>
        <p>{error.status === 404 ? 'This record may no longer be available.' : error.message}</p>
        {error.status !== 404 && <Button onClick={() => setAttempt(value => value + 1)}><RefreshCw size={16} />Retry</Button>}
      </section> : record && <>
        <div className="details-grid">
          <section className="details-card" aria-labelledby="record-summary">
            <div className="details-card-heading"><h2 id="record-summary">{record[resource.referenceField]}</h2><StatusBadge status={record.status} /></div>
            <dl className="record-fields">
              <div><dt>{resource.referenceLabel}</dt><dd>{record[resource.referenceField]}</dd></div>
              <div><dt>{resource.categoryLabel === 'Type' ? 'Incident Type' : 'Topic'}</dt><dd>{record[resource.categoryField]}</dd></div>
              {resource.path === '/incidents' && <div><dt>Location</dt><dd>{record.location}</dd></div>}
              {record.phoneNumber && <div><dt>Phone Number</dt><dd>{record.phoneNumber}</dd></div>}
              <div><dt>Created Date</dt><dd><DateCell value={record.createdAt} /></dd></div>
              {record.updatedAt && <div><dt>Updated Date</dt><dd><DateCell value={record.updatedAt} /></dd></div>}
            </dl>
            {!confidential && <div className="saved-note"><h3>Admin Note</h3><p>{record.adminNote || 'No admin note recorded.'}</p></div>}
          </section>
          {canUpdate && <section className="details-card" aria-labelledby="update-status-heading">
            <h2 id="update-status-heading">Update status</h2><p className="section-description">Choose a new status and add an optional internal note.</p>
            <form className="status-form" onSubmit={submit}>
              {success && <div className="save-success" role="status"><CheckCircle2 size={18} />{success}</div>}
              {saveError && <div className="form-error" role="alert">{saveError}</div>}
              <label htmlFor="new-status">Status</label>
              <select id="new-status" value={status} disabled={saving} onChange={event => { setStatus(event.target.value); setSuccess(''); }}>
                {resource.statuses.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
              <label htmlFor="admin-note">Admin Note <span>(optional)</span></label>
              <textarea id="admin-note" rows={5} value={note} disabled={saving} maxLength={1000}
                onChange={event => setNote(event.target.value)} placeholder="Add a short internal note…" aria-describedby="note-help" />
              <p className="form-help" id="note-help">Notes are saved with status changes and are never included in student SMS. {note.length}/1,000</p>
              <Button type="submit" disabled={saving || record.status === status}>
                {saving && <span className="spinner spinner--small" aria-hidden="true" />}{saving ? 'Updating…' : 'Update Status'}
              </Button>
              {saveError && <Button variant="secondary" disabled={saving} onClick={() => setAttempt(value => value + 1)}>Refresh details</Button>}
            </form>
          </section>}
        </div>
        {canRefer && <section className="details-card"><h2>Referral</h2><p>Share the report with the other response team without duplicating it.</p>
          <Button variant="secondary" onClick={async () => { try { await referIncident(id, medicalRecord ? 'security' : 'medical'); setAttempt(value => value + 1); }
            catch (failure) { setSaveError(failure.message); } }}>Refer to {medicalRecord ? 'Security' : 'Medical'}</Button></section>}
        <section className="details-card history-card" aria-labelledby="status-history-heading"><h2 id="status-history-heading">Status history</h2>
          {record.statusHistory?.length ? <ol className="status-history">
            {[...record.statusHistory].reverse().map((entry, index) => <li key={entry.changedAt + ':' + index}>
              <span className="history-dot" aria-hidden="true" /><div>
                <div className="history-heading"><StatusBadge status={entry.status} /><DateCell value={entry.changedAt} /></div>
                {entry.note && <p>{entry.note}</p>}
              </div>
            </li>)}
          </ol> : <p className="section-description">No status changes recorded yet.</p>}
        </section>
      </>}
  </div>;
}
