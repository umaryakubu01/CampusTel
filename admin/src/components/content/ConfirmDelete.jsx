import { useEffect, useRef } from 'react';
import Button from '../common/Button';

export default function ConfirmDelete({ resource, record, saving, error, onCancel, onDelete }) {
  const dialog = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current;
    element.showModal();
    return () => { element.close(); previous?.focus(); };
  }, []);
  return <dialog ref={dialog} className="content-dialog" aria-labelledby="delete-title" aria-describedby="delete-description"
    onCancel={event => { event.preventDefault(); if (!saving) onCancel(); }}>
    <h2 id="delete-title">Delete {resource.singular.toLowerCase()}?</h2>
    <p id="delete-description">“{record.title}” will be permanently deleted. This action cannot be undone.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    <div className="button-row">
      <Button variant="secondary" autoFocus disabled={saving} onClick={onCancel}>Cancel</Button>
      <Button className="danger-button" disabled={saving} onClick={onDelete}>{saving ? 'Deleting…' : 'Delete'}</Button>
    </div>
  </dialog>;
}
