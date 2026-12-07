import { useEffect, useMemo, useState } from 'react';
import { options } from '../../content/options';
import { buildContext, objectiveFor, seatsOf } from '../../model';
import { SECRET_AIM } from './Room';
import { formatClock, roundClockSeconds } from './rules';
import { getPlayer, setPlayerName } from './rooms/player';
import { rooms } from './rooms/local';
import { normaliseCode, seatOf, takenSeats, type Player, type Room } from './rooms/service';
import { emojiFor, nameFor } from './town';
import styles from './Play.module.css';
import ui from './Rooms.module.css';

// N16: the lobby. A host creates a room for a strategy; people browse open rooms or type a
// code, and take a seat. Seats are the roles in that strategy (4, 6, 6 or 8). Empty seats
// are played by bots; people without a seat watch on the big screen.

export const optionById = (id: string) => options.find((o) => o.id === id);

/** The seats a room for this strategy has: Scania first, then every company that decides. */
export function seatsForOption(optionId: string): string[] {
  const option = optionById(optionId);
  return option ? seatsOf(buildContext(option)) : [];
}

function NameField({ player, onChange }: { player: Player; onChange: (p: Player) => void }) {
  return (
    <label className={ui.name}>
      <span>Your nickname</span>
      <input
        className={styles.askInput}
        value={player.name}
        maxLength={24}
        autoComplete="nickname"
        placeholder="e.g. Sam"
        onChange={(e) => onChange(setPlayerName(e.target.value))}
      />
    </label>
  );
}

export function RoomsScreen({
  initialCode = '',
  onCreate,
  onJoin,
  onBack,
}: {
  initialCode?: string;
  onCreate: () => void;
  onJoin: (code: string) => void;
  onBack: () => void;
}) {
  const [player, setPlayer] = useState(getPlayer);
  const [open, setOpen] = useState<Room[]>([]);
  const [code, setCode] = useState(normaliseCode(initialCode));
  const [error, setError] = useState('');
  const named = player.name.trim().length > 0;

  useEffect(() => {
    const svc = rooms();
    void svc.list().then(setOpen);
    const stop = svc.watchList(setOpen);
    // Rooms go stale without anyone saying so; look again now and then.
    const id = window.setInterval(() => void svc.list().then(setOpen), 5000);
    return () => {
      stop();
      window.clearInterval(id);
    };
  }, []);

  const join = async (c: string) => {
    if (!named) {
      setError('Pick a nickname first.');
      return;
    }
    const room = await rooms().get(c);
    if (!room) setError(`No room called ${c}. Check the code on the big screen.`);
    else onJoin(c);
  };

  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>Rooms</h1>
      <p className={styles.lead}>Play Who shows up? together, each on your own screen.</p>

      <NameField player={player} onChange={setPlayer} />

      <section className={ui.panel} aria-labelledby="join-title">
        <h2 id="join-title" className={ui.panelTitle}>
          Join with a code
        </h2>
        <form
          className={ui.codeForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (code.length === 4) void join(code);
          }}
        >
          <input
            className={ui.code}
            value={code}
            onChange={(e) => {
              setCode(normaliseCode(e.target.value));
              setError('');
            }}
            aria-label="Room code"
            placeholder="ABCD"
            autoCapitalize="characters"
            autoComplete="off"
            inputMode="text"
          />
          <button type="submit" className={styles.yes} disabled={code.length !== 4}>
            Join
          </button>
        </form>
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
      </section>

      <section className={ui.panel} aria-labelledby="open-title">
        <h2 id="open-title" className={ui.panelTitle}>
          Open rooms
        </h2>
        {open.length === 0 ? (
          <p className={styles.askHint}>No open rooms yet. Make one!</p>
        ) : (
          <ul className={ui.roomList}>
            {open.map((r) => {
              const option = optionById(r.optionId);
              return (
                <li key={r.code}>
                  <button type="button" className={ui.roomRow} onClick={() => void join(r.code)}>
                    <strong className={ui.roomCode}>{r.code}</strong>
                    <span>{option?.title ?? r.optionId}</span>
                    <span className={ui.roomSeats}>
                      {takenSeats(r)} / {r.seats.length} seats · {r.hostName}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <button
        type="button"
        className={styles.play}
        onClick={() => (named ? onCreate() : setError('Pick a nickname first.'))}
      >
        ＋ New room
      </button>
      <button type="button" className={styles.linkButton} onClick={onBack}>
        ← Back
      </button>
    </main>
  );
}

/** Creates a room for a strategy and returns its code. */
export async function createRoom(optionId: string): Promise<string> {
  const room = await rooms().create(optionId, seatsForOption(optionId), getPlayer());
  return room.code;
}

export function LobbyScreen({
  code,
  onPlaying,
  onLeave,
}: {
  code: string;
  onPlaying: (room: Room) => void;
  onLeave: () => void;
}) {
  const me = useMemo(() => getPlayer(), []);
  const [room, setRoom] = useState<Room | null | undefined>(undefined);
  const [error, setError] = useState('');

  useEffect(() => {
    const svc = rooms();
    void svc.get(code).then(setRoom);
    return svc.watch(code, setRoom);
  }, [code]);

  useEffect(() => {
    if (room && room.status === 'playing') onPlaying(room);
  }, [room, onPlaying]);

  if (room === undefined) return <main className={styles.menu} aria-busy="true" />;
  if (room === null)
    return (
      <main className={styles.menu}>
        <h1 className={styles.subtitle}>This room is gone</h1>
        <p className={styles.lead}>It may have finished, or nobody used it for a while.</p>
        <button type="button" className={styles.play} onClick={onLeave}>
          ← Rooms
        </button>
      </main>
    );

  const option = optionById(room.optionId);
  const mine = seatOf(room, me.id);
  const host = room.hostId === me.id;
  const driver = room.seats.find((s) => s.actorId === 'scania');
  const deliveries = option ? buildContext(option).relations.length : 0;
  const people = takenSeats(room);

  const claim = async (actorId: string) => {
    const r = await rooms().claimSeat(code, actorId, me);
    if (r.ok) {
      setError('');
      setRoom(r.room);
    } else {
      setError(
        r.reason === 'taken'
          ? 'Someone just took that seat. Pick another.'
          : r.reason === 'started'
            ? 'The game has started.'
            : 'That seat is not in this room.',
      );
    }
  };

  return (
    <main className={styles.menu}>
      <p className={ui.codeLabel}>Room code</p>
      <p className={ui.bigCode} aria-label={`Room code ${room.code.split('').join(' ')}`}>
        {room.code}
      </p>
      <p className={styles.lead}>
        {option?.title} · {room.seats.length} seats · {formatClock(roundClockSeconds(deliveries))}{' '}
        on the clock
      </p>

      <section className={ui.panel} aria-labelledby="seats-title">
        <h2 id="seats-title" className={ui.panelTitle}>
          Pick a seat
        </h2>
        <p className={styles.askHint}>
          Empty seats are played by 🤖 bots. Scania drives; everyone else decides whether their
          company shows up.
        </p>
        <ul className={ui.seats}>
          {room.seats.map((s) => {
            const isMine = s.playerId === me.id;
            const taken = !!s.playerId && !isMine;
            return (
              <li key={s.actorId}>
                <button
                  type="button"
                  className={isMine ? ui.seatMine : taken ? ui.seatTaken : ui.seat}
                  disabled={taken}
                  aria-pressed={isMine}
                  onClick={() => (isMine ? undefined : void claim(s.actorId))}
                >
                  <span className={ui.seatEmoji} aria-hidden="true">
                    {emojiFor(s.actorId)}
                  </span>
                  <strong>{nameFor(s.actorId)}</strong>
                  <span className={ui.seatWho}>
                    {s.playerId
                      ? `${isMine ? 'You' : s.playerName}${s.ready ? ' ✓ ready' : ''}`
                      : s.actorId === 'scania'
                        ? 'Driver: needs a person'
                        : '🤖 bot for now'}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {error && (
          <p className={ui.error} role="alert">
            {error}
          </p>
        )}
      </section>

      {mine && mine.actorId !== 'scania' && (
        <p className={ui.secret}>
          <span aria-hidden="true">🤫</span> Your secret aim:{' '}
          {SECRET_AIM[objectiveFor(mine.actorId)]}
        </p>
      )}

      <div className={styles.doneButtons}>
        {mine && (
          <button
            type="button"
            className={mine.ready ? styles.secondary : styles.play}
            onClick={() => void rooms().setReady(code, me.id, !mine.ready)}
          >
            {mine.ready ? '✓ Ready' : 'I’m ready'}
          </button>
        )}
        {host && (
          <button
            type="button"
            className={styles.play}
            disabled={!driver?.playerId}
            title={driver?.playerId ? undefined : 'Someone has to take the Scania seat and drive.'}
            onClick={() => void rooms().start(code, me.id)}
          >
            ▶ Start ({people} {people === 1 ? 'person' : 'people'})
          </button>
        )}
      </div>
      {host && !driver?.playerId && (
        <p className={styles.askHint}>Someone has to take the 🏭 Scania seat to drive.</p>
      )}
      {!host && <p className={styles.askHint}>{room.hostName} starts the game.</p>}

      <p className={styles.extra}>
        No seat? Watch on the{' '}
        <a href={`/play/#present=${room.code}`} target="_blank" rel="noreferrer">
          📺 big screen
        </a>
        .
      </p>

      <div className={ui.row}>
        {mine && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => void rooms().leaveSeat(code, me.id)}
          >
            Leave my seat
          </button>
        )}
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            void rooms().leaveSeat(code, me.id);
            onLeave();
          }}
        >
          ← Leave the room
        </button>
      </div>
    </main>
  );
}
