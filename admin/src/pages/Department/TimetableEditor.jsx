import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Plus, Download, Upload, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { timetables, academicSettings, departments } from '../../services/phase2Service';
import Loading from '../../components/common/Loading';
import Button from '../../components/common/Button';
import '../Administration/phase2.css';
const blankEntry = () => ({ courseCode: '', courseTitle: '', examDate: '', startTime: '', endTime: '', venue: '' });
export default function TimetableEditor() {
  const { id } = useParams(); const isNew = id === 'new';
  const { admin } = useAuth(); const navigate = useNavigate();
  const [form, setForm] = useState({ departmentId: '', level: '100', academicSession: '', semester: 'first', entries: [] });
  const [savedForm, setSavedForm] = useState(null);
  const [departmentOptions, setDepartmentOptions] = useState([]);
  const [status, setStatus] = useState('draft');
  const [revisionStarted, setRevisionStarted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(''); const [success, setSuccess] = useState('');
  const [file, setFile] = useState(null); const [preview, setPreview] = useState(null);
  useEffect(() => {
    const controller = new AbortController(); setLoading(true); setError('');
    Promise.all([isNew ? Promise.resolve(null) : timetables.get(id, controller.signal), academicSettings.get(controller.signal),
      admin?.role === 'super_admin' ? departments.list(controller.signal) : Promise.resolve([])])
      .then(([record, settings, options]) => { if (!controller.signal.aborted) {
        setDepartmentOptions(options);
        const loadedForm = record ? { departmentId: record.departmentId, level: record.level, academicSession: record.academicSession,
          semester: record.semester, entries: (record.draftRevision?.startedAt ? record.draftRevision.entries : record.entries).map(({ courseCode, courseTitle, examDate, startTime, endTime, venue }) =>
            ({ courseCode, courseTitle, examDate, startTime, endTime, venue })) }
          : { departmentId: '', level: '100', academicSession: settings?.currentAcademicSession || '', semester: settings?.currentSemester || 'first', entries: [] };
        setForm(loadedForm); setSavedForm(loadedForm);
        setStatus(record?.status || 'draft');
        setRevisionStarted(Boolean(record?.draftRevision?.startedAt));
      } }).catch(failure => { if (!controller.signal.aborted) setError(failure.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, isNew, admin?.role]);
  const editEntry = (index, key, value) => setForm(current => ({ ...current,
    entries: current.entries.map((entry, position) => position === index ? { ...entry, [key]: value } : entry) }));
  const save = async () => {
    setBusy(true); setError(''); setSuccess('');
    try {
      const payload = { ...form, entries: form.entries.map(entry => ({ ...entry, courseCode: entry.courseCode.trim().toUpperCase() })) };
      const result = isNew ? await timetables.create(payload) : await timetables.update(id, status === 'published'
        ? { entries: payload.entries } : { level: payload.level, academicSession: payload.academicSession, semester: payload.semester, entries: payload.entries });
      setSuccess('Draft saved.');
      setForm(payload); setSavedForm(payload);
      if (isNew) navigate('/timetables/' + result.data._id, { replace: true });
    } catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const publish = async next => {
    setBusy(true); setError(''); setSuccess('');
    try { await timetables.publication(id, next); setStatus(next); setRevisionStarted(false); setSuccess(next === 'published' ? 'Timetable published.' : 'Timetable unpublished.'); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const remove = async () => {
    if (!window.confirm('Delete this unpublished timetable? This cannot be undone.')) return;
    setBusy(true); setError('');
    try { await timetables.remove(id); navigate('/timetables'); }
    catch (failure) { setError(failure.message); setBusy(false); }
  };
  const previewFile = async () => {
    if (!file) return setError('Choose a CSV or Excel file first.');
    setBusy(true); setError(''); setPreview(null);
    try { setPreview(await timetables.preview(file, { level: form.level, academicSession: form.academicSession,
      semester: form.semester, ...(form.departmentId ? { departmentId: form.departmentId } : {}) })); }
    catch (failure) { setError(failure.message); }
    finally { setBusy(false); }
  };
  const template = async format => {
    try { const blob = await timetables.template(format); const url = URL.createObjectURL(blob);
      const link = document.createElement('a'); link.href = url; link.download = `campustel-exams-template.${format}`;
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) { setError(failure.message); }
  };
  const editable = admin?.role === 'department_admin' && (status !== 'published' || revisionStarted);
  const hasUnsavedChanges = JSON.stringify(form) !== JSON.stringify(savedForm);
  return <div className="phase2-page"><div className="page-heading"><h1>{isNew ? 'New timetable' : `${form.level} level timetable`}</h1>
    <p>{isNew ? 'Start a departmental examination draft.' : `${form.academicSession} · ${form.semester} semester · ${status}`}</p></div>
    <Link className="view-link" to="/timetables">← Back to timetables</Link>
    {loading ? <Loading label="Loading timetable…" /> : <>
      {error && <p className="phase2-error" role="alert">{error}</p>}
      {success && <p className="phase2-success" role="status">{success}</p>}
      <section className="phase2-panel"><h2>Timetable details</h2><div className="phase2-form">
        {admin?.role === 'super_admin' && <label>Department <select disabled value={form.departmentId} onChange={event => setForm(current => ({ ...current, departmentId: event.target.value }))}>
          <option value="">Choose department</option>{departmentOptions.filter(item => item.isActive || item._id === form.departmentId).map(item =>
            <option key={item._id} value={item._id}>{item.name} ({item.code})</option>)}</select></label>}
        <label>Academic level <input disabled={!editable || status === 'published'} value={form.level} pattern="[1-9][0-9]{1,3}" onChange={event => setForm(current => ({ ...current, level: event.target.value }))} /></label>
        <label>Academic session <input disabled={!editable || status === 'published'} value={form.academicSession} placeholder="2026/2027" onChange={event => setForm(current => ({ ...current, academicSession: event.target.value }))} /></label>
        <label>Semester <select disabled={!editable || status === 'published'} value={form.semester} onChange={event => setForm(current => ({ ...current, semester: event.target.value }))}>
          <option value="first">First</option><option value="second">Second</option></select></label></div></section>
      <section className="phase2-panel"><h2>Examination entries</h2>
        {!form.entries.length && <p className="phase2-muted">No examination entries yet. Add one manually or preview an import.</p>}
        {form.entries.map((entry, index) => <div className="phase2-entry" key={index}><h3>Entry {index + 1}</h3>
          <div className="phase2-entry-grid">{[
            ['courseCode', 'Course code', 'text'], ['courseTitle', 'Course title', 'text'], ['examDate', 'Exam date', 'date'],
            ['startTime', 'Start time', 'time'], ['endTime', 'End time', 'time'], ['venue', 'Venue', 'text'],
          ].map(([key, label, type]) => <label key={key}>{label}<input type={type} disabled={!editable} value={entry[key]}
            onChange={event => editEntry(index, key, event.target.value)} /></label>)}</div>
          {editable && <Button variant="secondary" onClick={() => setForm(current => ({ ...current, entries: current.entries.filter((_, position) => position !== index) }))}><Trash2 size={15} />Remove entry</Button>}
        </div>)}
        {editable && <Button variant="secondary" onClick={() => setForm(current => ({ ...current, entries: [...current.entries, blankEntry()] }))}><Plus size={16} />Add entry</Button>}
      </section>
      {editable && <section className="phase2-panel"><h2>Import timetable entries</h2>
        <div className="phase2-upload"><p className="phase2-muted">Download the six-column template. CSV must use UTF-8; Excel must be .xlsx. Maximum 1 MB and 500 rows. Preview checks each row before it can replace the current entries.</p>
          <div className="phase2-actions"><Button variant="secondary" onClick={() => template('csv')}><Download size={15} />CSV template</Button>
            <Button variant="secondary" onClick={() => template('xlsx')}><Download size={15} />Excel template</Button></div>
          <label>Upload file <input type="file" accept=".csv,.xlsx" onChange={event => { setFile(event.target.files?.[0] || null); setPreview(null); }} /></label>
          <Button onClick={previewFile} disabled={busy || !file}><Upload size={15} />Preview file</Button></div>
        {preview && <div className="phase2-confirm" role="region" aria-label="Import preview"><h3>Import preview</h3>
          <p>{preview.entries.length} rows parsed; {preview.errors.length} errors.</p>
          {preview.errors.length > 0 && <ul className="phase2-row-errors">{preview.errors.map(({ row, message }, index) => <li key={index}>Row {row}: {message}</li>)}</ul>}
          {preview.valid && <><p>First course: {preview.entries[0]?.courseCode}</p><Button onClick={() => {
            setForm(current => ({ ...current, entries: preview.entries })); setPreview(null); setSuccess('Previewed entries added. Save the draft to persist them.');
          }}>Use previewed entries</Button></>}
        </div>}
      </section>}
      <div className="phase2-actions">
        {editable && <Button onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Save draft'}</Button>}
        {admin?.role === 'department_admin' && !isNew && status === 'published' && !revisionStarted && <Button variant="secondary" disabled={busy} onClick={async () => {
          setBusy(true); setError(''); try { await timetables.revision(id); setRevisionStarted(true); setSuccess('Draft revision started. Published entries remain available to students.'); }
          catch (failure) { setError(failure.message); } finally { setBusy(false); }
        }}>Start draft revision</Button>}
        {admin?.role === 'department_admin' && !isNew && status === 'published' && !revisionStarted && <Button variant="secondary" onClick={() => publish('unpublished')} disabled={busy}>Unpublish</Button>}
        {admin?.role === 'department_admin' && !isNew && (status !== 'published' || revisionStarted) && <Button onClick={() => publish('published')} disabled={busy || !form.entries.length || hasUnsavedChanges}>Publish saved timetable</Button>}
        {!isNew && editable && hasUnsavedChanges && <span className="phase2-muted">Save changes before publishing.</span>}
        {!isNew && editable && status !== 'published' && <Button variant="secondary" onClick={remove} disabled={busy}>Delete timetable</Button>}
      </div>
    </>}
  </div>;
}
