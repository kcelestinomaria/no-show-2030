import { useEffect, useMemo, useState } from 'react';
import type { Option } from '../../domain/types';
import type { DriveResult } from './Drive';
import { playtestRow, readPlaytests, savePlaytest, toCsv, toSheetRow } from './playtest';
import styles from './Play.module.css';

// N24: the playtest sheet on the results screen. The numbers are filled in already; the
// facilitator adds what felt wrong, then copies the row into the run sheet or downloads
// every playtest from this browser as a spreadsheet.

function save(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob(['﻿' + text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function PlaytestPanel({
  option,
  result,
  runId,
  endedAt,
  stopsTotal,
}: {
  option: Option;
  result: DriveResult;
  runId: string;
  endedAt: number;
  stopsTotal: number;
}) {
  const row = useMemo(
    () => playtestRow(option, result, { id: runId, endedAt, stopsTotal }),
    [option, result, runId, endedAt, stopsTotal],
  );
  const [notes, setNotes] = useState('');
  const [copied, setCopied] = useState(false);
  // Saved as soon as the round ends, and again when notes are added.
  useEffect(() => {
    savePlaytest({ ...row, notes });
  }, [row, notes]);

  const n = readPlaytests().findIndex((r) => r.id === row.id) + 1 || 1;
  const sheet = toSheetRow(n, { ...row, notes });
  const fines = Object.values(row.fines).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <details className={styles.planCard}>
      <summary>📋 Playtest sheet</summary>
      <dl className={styles.sheet} aria-label="This round, for the playtest sheet">
        <div>
          <dt>Stops made</dt>
          <dd>
            {row.stopsMade} / {row.stopsTotal} ({row.pct}%
            {row.pct < 60
              ? ', clock too tight?'
              : row.pct >= 100 && (row.timeLeftS ?? 0) > 30
                ? ', clock too loose?'
                : ''}
            )
          </dd>
        </div>
        <div>
          <dt>Time left</dt>
          <dd>{row.timeLeftS === null ? '—' : `${row.timeLeftS}s`}</dd>
        </div>
        <div>
          <dt>Fines</dt>
          <dd>{fines}</dd>
        </div>
        {row.slowestStop && (
          <div>
            <dt>Slowest stop</dt>
            <dd>
              {row.slowestStop.label} ({row.slowestStop.seconds}s)
            </dd>
          </div>
        )}
        {row.longestTalk && (
          <div>
            <dt>Longest answer</dt>
            <dd>
              {row.longestTalk.decider} ({row.longestTalk.seconds}s)
            </dd>
          </div>
        )}
      </dl>
      <label className={styles.askHint} htmlFor="playtest-notes">
        What felt wrong?
      </label>
      <input
        id="playtest-notes"
        className={styles.askInput}
        value={notes}
        maxLength={300}
        autoComplete="off"
        onChange={(e) => setNotes(e.target.value)}
      />
      <div className={styles.doneButtons}>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() =>
            void navigator.clipboard?.writeText(sheet).then(
              () => setCopied(true),
              () => {},
            )
          }
        >
          {copied ? '✓ Copied' : '⧉ Copy the row for the run sheet'}
        </button>
        <button
          type="button"
          className={styles.linkButton}
          onClick={() =>
            save(
              `truck-town-playtests-${new Date().toISOString().slice(0, 10)}.csv`,
              toCsv(readPlaytests()),
              'text/csv;charset=utf-8',
            )
          }
        >
          ⬇ Every playtest in this browser (CSV)
        </button>
      </div>
    </details>
  );
}
