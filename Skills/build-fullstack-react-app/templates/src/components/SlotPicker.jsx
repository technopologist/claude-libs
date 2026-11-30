import { formatTime } from '../utils/time';

// Grid of start times for one day. A slot is selectable when it and the
// following (length - 1) slots are all free and still in the future.
export function canStartAt(slots, index, length) {
  const run = slots.slice(index, index + length);
  return run.length === length && run.every((s) => !s.past && s.remaining > 0);
}

export default function SlotPicker({ slots, length, selected, onSelect, capacity }) {
  return (
    <div className="slots" role="group" aria-label="Start time">
      {slots.map((s, i) => {
        const ok = canStartAt(slots, i, length);
        const isSel = selected === s.start;
        return (
          <button
            key={s.start}
            type="button"
            className={`slot ${isSel ? 'selected' : ''}`}
            disabled={!ok}
            aria-pressed={isSel}
            onClick={() => onSelect(s.start)}
          >
            <span>{formatTime(s.start)}</span>
            {capacity > 1 && !s.past && <small>{s.remaining} left</small>}
            {s.remaining === 0 && !s.past && <small>Booked</small>}
          </button>
        );
      })}
    </div>
  );
}
