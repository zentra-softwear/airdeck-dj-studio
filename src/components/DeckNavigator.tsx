import { ChevronLeft, ChevronRight } from 'lucide-react';
import { STUDIO_DECKS } from '../types/decks';

interface DeckNavigatorProps {
  activeIndex: number;
  onSelectDeck: (index: number) => void;
  onPrev: () => void;
  onNext: () => void;
  cameraEnabled: boolean;
}

export function DeckNavigator({
  activeIndex,
  onSelectDeck,
  onPrev,
  onNext,
  cameraEnabled,
}: DeckNavigatorProps) {
  return (
    <nav className="deck-nav-strip" aria-label="Navegación entre interfaces DJ">
      <div className="deck-tabs" role="tablist">
        {STUDIO_DECKS.map((deck, idx) => {
          const active = idx === activeIndex;
          return (
            <button
              key={deck.id}
              id={`tab-deck-${deck.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              className={`deck-tab ${active ? 'is-active' : ''}`}
              onClick={() => onSelectDeck(idx)}
            >
              <span className="deck-tab-num">{deck.num}</span>
              <span className="deck-tab-text">
                <span className="deck-tab-title">{deck.title}</span>
                <span className="deck-tab-sub">{deck.subtitle}</span>
              </span>
            </button>
          );
        })}
      </div>

      <div className="swipe-controls">
        <span className="swipe-hint">
          {cameraEnabled ? 'SWIPE CON PALMA ABIERTA O ← / →' : 'SWIPE TÁCTIL O ← / →'}
        </span>
        <button
          id="btn-swipe-prev"
          type="button"
          className="hw-btn compact"
          onClick={onPrev}
          disabled={activeIndex === 0}
          aria-label="Interfaz anterior"
        >
          <ChevronLeft size={16} />
        </button>
        <button
          id="btn-swipe-next"
          type="button"
          className="hw-btn compact"
          onClick={onNext}
          disabled={activeIndex === STUDIO_DECKS.length - 1}
          aria-label="Siguiente interfaz"
        >
          <ChevronRight size={16} />
        </button>
      </div>
    </nav>
  );
}
