import { useRef, useState } from 'react';
import type { ImportResult } from '../../store/saves';
import { useGameStore } from '../../store/gameStore';
import type { GameState } from '../../types';
import { describeSave, IMPORT_ERRORS, readSaveText } from '../saveFile';
import { Button } from './Button';

interface SaveImportProps {
  /** Partie que l'import remplacerait. */
  current: GameState | null;
}

/** Choisit un fichier d'export, montre ce qu'il contient, puis demande confirmation. */
export function SaveImport({ current }: SaveImportProps) {
  const importGame = useGameStore((store) => store.importGame);
  const inputRef = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult | null>(null);

  const read = async (file: File | undefined) => {
    if (file) {
      setResult(readSaveText(await file.text()));
    }
  };

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          void read(event.target.files?.[0]);
          // Permet de choisir deux fois de suite le même fichier.
          event.target.value = '';
        }}
      />
      {result?.ok ? (
        <div className="animate-rise rounded-2xl border border-line bg-canvas p-4 text-sm">
          <p className="font-medium">Partie trouvée</p>
          <p className="mt-1 text-pretty tabular-nums">{describeSave(result.game)}</p>
          {current && (
            <p className="mt-3 text-pretty text-ink-soft tabular-nums">
              Elle remplacera ta partie en cours&nbsp;: {describeSave(current)}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button
              variant={current ? 'danger' : 'primary'}
              onClick={() => {
                importGame(result.game);
                window.scrollTo({ top: 0 });
              }}
            >
              {current ? 'Remplacer ma partie' : 'Reprendre cette partie'}
            </Button>
            <Button onClick={() => setResult(null)}>Annuler</Button>
          </div>
        </div>
      ) : (
        <Button className="w-full" onClick={() => inputRef.current?.click()}>
          Importer une partie
        </Button>
      )}
      {result?.ok === false && (
        <p role="alert" className="mt-3 text-sm font-medium text-pretty text-loss">
          {IMPORT_ERRORS[result.error]}
        </p>
      )}
    </>
  );
}
