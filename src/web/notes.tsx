import type { Note } from '../review/types';

export function Notes({notes, reopen}: {notes: Note[]; reopen(id: number): void}) {
  return <section class="sheet-notes" aria-label="Notes"><h2>Notes</h2>{!notes.length && <p>No notes yet.</p>}{notes.map(note => <article class="sheet-note" key={note.id} id={`note-${note.id}`}><div><strong>{note.id}.</strong> <span>{note.text}</span></div><small>{note.open ? 'Open' : 'Resolved'}</small>{!note.open && <button onClick={() => reopen(note.id)}>Reopen</button>}{note.replies.map((reply, i) => <p class="sheet-reply" key={i}><small>{reply.date}</small><br/>{reply.text}</p>)}</article>)}</section>;
}
