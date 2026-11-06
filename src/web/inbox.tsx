import type { ViewerData } from '../server/types';
import type { Review } from '../review/types';
import { TileImage } from './grid';
import { locate, type Section } from './outline';

export function Inbox({ data, review, sections, onOpen }: { data: ViewerData; review: Review; sections: Section[]; onOpen(id: string): void }) {
  const items = review.screens.flatMap(screen => {
    const notes = screen.notes.filter(n => n.open);
    const match = locate(sections, screen.frame);
    return notes.length && match?.frame ? [{ screen, notes, match }] : [];
  });
  return <div class="inbox"><main>
    <h1>Open notes</h1>
    <p class="inbox-sub">{items.length ? `${items.reduce((n, i) => n + i.notes.length, 0)} open notes on ${items.length} screens` : 'No open notes. Notes you leave on a screen show here until an agent resolves them.'}</p>
    {items.map(({ screen, notes, match }) => <button class="inbox-item" key={screen.frame} onClick={() => onOpen(screen.frame)}>
      <TileImage data={data} tile={match.frame!} />
      <span class="inbox-body">
        <span class="inbox-title"><code>{screen.frame}</code> {match.frame!.name}</span>
        <span class="inbox-where"><span class="tag">{match.section.tag}</span>{match.entry.title}</span>
        {notes.map(n => <span class="inbox-note" key={n.id}><b>{n.id}</b>{n.text}</span>)}
      </span>
    </button>)}
  </main></div>;
}
