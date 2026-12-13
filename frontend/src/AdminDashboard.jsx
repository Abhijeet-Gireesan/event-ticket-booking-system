import { useCallback, useEffect, useState } from 'react';
import { Armchair, CalendarDays, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { api } from './api';

const emptyEvent = () => ({
  eventCode: '', name: '', venue: '', category: 'concert',
  startsAt: '', ticketPrice: '', seatsAvailable: '', description: ''
});

const localDateTime = value => {
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};

const formatDate = value => new Date(value).toLocaleString('en-IN', {
  dateStyle: 'medium', timeStyle: 'short'
});

export default function AdminDashboard({ token, onNotice, onEventsChanged }) {
  const [events, setEvents] = useState([]);
  const [form, setForm] = useState(emptyEvent);
  const [editingId, setEditingId] = useState(null);
  const [seatChanges, setSeatChanges] = useState({});
  const [busy, setBusy] = useState(false);

  const loadEvents = useCallback(async () => {
    try {
      setEvents(await api('/events/admin', { token }));
    } catch (error) {
      onNotice(error.message);
    }
  }, [token, onNotice]);

  useEffect(() => { loadEvents(); }, [loadEvents]);

  const resetForm = () => {
    setForm(emptyEvent());
    setEditingId(null);
  };

  const submitEvent = async event => {
    event.preventDefault();
    setBusy(true);
    const payload = {
      ...form,
      startsAt: new Date(form.startsAt).toISOString(),
      ticketPrice: Number(form.ticketPrice),
      seatsAvailable: Number(form.seatsAvailable)
    };
    try {
      await api(editingId ? `/events/${editingId}` : '/events', {
        method: editingId ? 'PUT' : 'POST', token, body: JSON.stringify(payload)
      });
      onNotice(editingId ? 'Event updated.' : 'Event created.');
      resetForm();
      await loadEvents();
      await onEventsChanged();
    } catch (error) {
      onNotice(error.message);
    } finally {
      setBusy(false);
    }
  };

  const editEvent = event => {
    setEditingId(event.id);
    setForm({
      eventCode: event.eventCode,
      name: event.name,
      venue: event.venue,
      category: event.category,
      startsAt: localDateTime(event.startsAt),
      ticketPrice: String(event.ticketPrice),
      seatsAvailable: String(event.seatsAvailable),
      description: event.description || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteEvent = async event => {
    if (!window.confirm(`Delete “${event.name}”?`)) return;
    try {
      await api(`/events/${event.id}`, { method: 'DELETE', token });
      onNotice('Event deleted.');
      await loadEvents();
      await onEventsChanged();
    } catch (error) {
      onNotice(error.message);
    }
  };

  const addSeats = async event => {
    const seats = Number(seatChanges[event.id]);
    if (!Number.isInteger(seats) || seats < 1) {
      onNotice('Enter a whole number of seats greater than zero.');
      return;
    }
    try {
      await api(`/events/${event.id}/add-seats`, {
        method: 'POST', token, body: JSON.stringify({ seats })
      });
      onNotice(`${seats} seats added to ${event.name}.`);
      setSeatChanges(current => ({ ...current, [event.id]: '' }));
      await loadEvents();
      await onEventsChanged();
    } catch (error) {
      onNotice(error.message);
    }
  };

  return (
    <section className="admin-dashboard">
      <div className="section-head admin-heading">
        <div>
          <div className="eyebrow muted">EVENT MANAGEMENT</div>
          <h2>Admin <em>studio.</em></h2>
          <p className="sub">Create events, update details, and manage ticket inventory.</p>
        </div>
        <div className="admin-count"><CalendarDays size={17}/>{events.length} events</div>
      </div>

      <form className="admin-form" onSubmit={submitEvent}>
        <div className="admin-form-heading">
          <div><span className="admin-kicker">{editingId ? 'EDIT EVENT' : 'NEW LISTING'}</span><h3>{editingId ? 'Update event details' : 'Create an event'}</h3></div>
          {editingId && <button className="admin-quiet" type="button" onClick={resetForm}><X size={15}/> Cancel edit</button>}
        </div>
        <div className="admin-fields">
          <label>Event code<input required minLength="2" maxLength="30" value={form.eventCode} onChange={e => setForm({ ...form, eventCode: e.target.value })} placeholder="EVT-MUSIC-04"/></label>
          <label>Event name<input required minLength="2" maxLength="120" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Summer Sessions"/></label>
          <label>Venue<input required minLength="2" maxLength="120" value={form.venue} onChange={e => setForm({ ...form, venue: e.target.value })} placeholder="Venue and city"/></label>
          <label>Category<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{['concert','conference','sports','theatre','other'].map(category => <option key={category} value={category}>{category[0].toUpperCase()+category.slice(1)}</option>)}</select></label>
          <label>Date and time<input required type="datetime-local" value={form.startsAt} onChange={e => setForm({ ...form, startsAt: e.target.value })}/></label>
          <label>Ticket price (₹)<input required type="number" min="0" step="0.01" value={form.ticketPrice} onChange={e => setForm({ ...form, ticketPrice: e.target.value })} placeholder="799"/></label>
          <label>Available seats<input required type="number" min="0" step="1" value={form.seatsAvailable} onChange={e => setForm({ ...form, seatsAvailable: e.target.value })} placeholder="120"/></label>
          <label className="admin-description">Description<textarea maxLength="1000" rows="3" value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="A short introduction for attendees"/></label>
        </div>
        <button className="primary admin-submit" disabled={busy} type="submit">{editingId ? <Save size={16}/> : <Plus size={17}/>} {busy ? 'Saving…' : editingId ? 'Save changes' : 'Create event'}</button>
      </form>

      <div className="admin-list-heading"><div><span className="admin-kicker">YOUR CATALOGUE</span><h3>Manage events</h3></div></div>
      <div className="admin-event-list">
        {events.map(event => (
          <article className="admin-event-row" key={event.id}>
            <div className="admin-event-main"><div className="admin-event-category">{event.category}</div><h4>{event.name}</h4><p>{event.eventCode} · {event.venue} · {formatDate(event.startsAt)}</p><small>{event.seatsAvailable} seats remaining · ₹{event.ticketPrice}</small></div>
            <div className="admin-row-actions">
              <div className="seat-add"><input aria-label={`Seats to add for ${event.name}`} type="number" min="1" step="1" placeholder="Seats" value={seatChanges[event.id] || ''} onChange={e => setSeatChanges({ ...seatChanges, [event.id]: e.target.value })}/><button type="button" title="Add seats" onClick={() => addSeats(event)}><Armchair size={15}/><span>Add</span></button></div>
              <button className="admin-icon-action" type="button" title="Edit event" onClick={() => editEvent(event)}><Pencil size={16}/></button>
              <button className="admin-icon-action danger" type="button" title="Delete event" onClick={() => deleteEvent(event)}><Trash2 size={16}/></button>
            </div>
          </article>
        ))}
        {!events.length && <div className="admin-empty">No events are listed yet. Create the first one above.</div>}
      </div>
    </section>
  );
}
