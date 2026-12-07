import { useEffect, useMemo, useRef, useState } from 'react';
import { options } from '../../content/options';
import { UsernameForm } from '../account/UsernameForm';
import { ROOM_CODE, normaliseCode, RoomError, seatsForTown, type RoomView } from '../../lib/rooms';
import { buildContext, objectiveFor } from '../../model';
import { SECRET_AIM } from './Room';
import { roomsApi, type Identity } from './rooms/backend';
import { formatClock, roundClockSeconds } from './rules';
import { emojiFor, nameFor } from './town';
import styles from './Play.module.css';
import ui from './Rooms.module.css';

// N16: the lobby, on Luke's rooms API (src/lib/rooms.ts). A host opens a room for a strategy
// and drives (the Scania seat); people browse open rooms or type the code, and take a
// company seat. Seats are the roles in that strategy (4, 6, 6 or 8). Empty seats are played
// by bots; people without a seat watch the big screen.

export const optionById = (id: string) => options.find((o) => o.id === id);

/** The seats a room for this strategy has: Scania first, then every company that decides. */
export function seatsForOption(optionId: string): string[] {
  return seatsForTown(optionId) ?? [];
}

const message = (e: unknown) =>
  e instanceof RoomError ? e.message : 'Something went wrong. Try again.';

/** Who you are: Luke's username form online, a nickname box offline. */
export function WhoAreYou({ identity }: { identity: Identity }) {
  if (identity.online) return <UsernameForm account={identity.account} submitLabel="Play" />;
  return (
    <label className={ui.name}>
      <span>Your nickname</span>
      <input
        className={styles.askInput}
        value={identity.localName}
        maxLength={24}
        autoComplete="nickname"
        placeholder="e.g. Sam"
        onChange={(e) => identity.setLocalName(e.target.value)}
      />
    </label>
  );
}

export function RoomsScreen({
  identity,
  initialCode = '',
  onCreate,
  onJoin,
  onBack,
}: {
  identity: Identity;
  initialCode?: string;
  onCreate: () => void;
  onJoin: (room: RoomView) => void;
  onBack: () => void;
}) {
  const { me } = identity;
  const api = useMemo(() => roomsApi(me), [me?.id, me?.nickname]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<RoomView[]>([]);
  const [mine, setMine] = useState<RoomView | null>(null);
  const [code, setCode] = useState(normaliseCode(initialCode));
  const [error, setError] = useState('');

  useEffect(() => {
    if (!me) return;
    let live = true;
    const look = () =>
      void api.listOpenRooms().then(
        (rooms) => live && setOpen(rooms),
        () => {},
      );
    look();
    // A room you are already in, to go back to after a reload.
    void api.myRoom().then(
      (room) => live && setMine(room),
      () => {},
    );
    const id = window.setInterval(look, 4000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [api, me]);

  const join = async (c: string) => {
    if (!me) return setError('Pick a name first.');
    try {
      onJoin(await api.findRoom(c));
    } catch (e) {
      setError(message(e));
    }
  };

  // A link with a code (#join=…) joins as soon as the player has a name.
  const tried = useRef(false);
  useEffect(() => {
    const linked = normaliseCode(initialCode);
    if (me && !tried.current && ROOM_CODE.test(linked)) {
      tried.current = true;
      void api.findRoom(linked).then(onJoin, (e: unknown) => setError(message(e)));
    }
  }, [me, initialCode, api, onJoin]);

  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>Rooms</h1>
      <p className={styles.lead}>Play Who shows up? together, each on your own screen.</p>

      <WhoAreYou identity={identity} />

      {me && mine && (
        <button type="button" className={styles.secondary} onClick={() => onJoin(mine)}>
          ↩ Back to room {mine.code}
        </button>
      )}

      <section className={ui.panel} aria-labelledby="join-title">
        <h2 id="join-title" className={ui.panelTitle}>
          Join with a code
        </h2>
        <form
          className={ui.codeForm}
          onSubmit={(e) => {
            e.preventDefault();
            if (ROOM_CODE.test(code)) void join(code);
          }}
        >
          <input
            className={ui.code}
            value={code}
            onChange={(e) => {
              setCode(normaliseCode(e.target.value).slice(0, 6));
              setError('');
            }}
            aria-label="Room code"
            placeholder="ABC234"
            autoCapitalize="characters"
            autoComplete="off"
          />
          <button type="submit" className={styles.yes} disabled={!ROOM_CODE.test(code) || !me}>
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
        {!me ? (
          <p className={styles.askHint}>Pick a name to see the open rooms.</p>
        ) : open.length === 0 ? (
          <p className={styles.askHint}>No open rooms yet. Make one!</p>
        ) : (
          <ul className={ui.roomList}>
            {open.map((r) => {
              const taken = r.seats.filter((s) => s.playerId).length;
              return (
                <li key={r.id}>
                  <button type="button" className={ui.roomRow} onClick={() => onJoin(r)}>
                    <strong className={ui.roomCode}>{r.code}</strong>
                    <span>{optionById(r.town)?.title ?? r.town}</span>
                    <span className={ui.roomSeats}>
                      {taken} / {r.seats.length} seats · {r.hostName}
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
        onClick={() => (me ? onCreate() : setError('Pick a name first.'))}
      >
        ＋ New room
      </button>
      <button type="button" className={styles.linkButton} onClick={onBack}>
        ← Back
      </button>
    </main>
  );
}

/** Opens a room for a strategy. The host takes the Scania seat: the host's screen drives. */
export async function createRoom(identity: Identity, optionId: string): Promise<RoomView> {
  const api = roomsApi(identity.me);
  const room = await api.createRoom(optionId);
  return api.claimSeat(room.id, 'scania');
}

/** Starts the game: the host only. Returns the run the answers are logged to. */
export async function startRoom(identity: Identity, room: RoomView) {
  const deliveries = buildContext(optionById(room.town)!).relations.length;
  return roomsApi(identity.me).startRoom(room.id, roundClockSeconds(deliveries));
}

export function LobbyScreen({
  identity,
  roomId,
  onPlaying,
  onLeave,
}: {
  identity: Identity;
  roomId: string;
  /** The game started. The host gets the run id; everyone else gets it from the host's screen. */
  onPlaying: (room: RoomView, runId: string | null) => void;
  onLeave: () => void;
}) {
  const { me } = identity;
  const api = useMemo(() => roomsApi(me), [me?.id, me?.nickname]); // eslint-disable-line react-hooks/exhaustive-deps
  const [room, setRoom] = useState<RoomView | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  useEffect(() => api.watchRoom(roomId, setRoom), [api, roomId]);
  // Keep the room from being cleaned up while it is on screen.
  useEffect(() => {
    const id = window.setInterval(() => void api.keepAlive(roomId).catch(() => {}), 60_000);
    return () => window.clearInterval(id);
  }, [api, roomId]);

  const host = !!room && room.hostId === me?.id;
  useEffect(() => {
    // The host moves on when its own start call returns (it needs the run id).
    if (room && room.status === 'playing' && !host) onPlaying(room, null);
  }, [room, host, onPlaying]);

  if (room === undefined) return <main className={styles.menu} aria-busy="true" />;
  if (room === null || room.status === 'closed' || room.status === 'finished')
    return (
      <main className={styles.menu}>
        <h1 className={styles.subtitle}>This room is closed</h1>
        <p className={styles.lead}>It may have finished, or nobody used it for a while.</p>
        <button type="button" className={styles.play} onClick={onLeave}>
          ← Rooms
        </button>
      </main>
    );

  const option = optionById(room.town);
  const mine = room.seats.find((s) => s.playerId === me?.id);
  const deliveries = option ? buildContext(option).relations.length : 0;
  const people = room.seats.filter((s) => s.playerId).length;

  const claim = async (seat: string) => {
    try {
      setRoom(await api.claimSeat(room.id, seat));
      setError('');
    } catch (e) {
      setError(message(e));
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
          {host ? 'You drive. Who decides?' : 'Pick a seat'}
        </h2>
        <p className={styles.askHint}>
          {room.hostName} drives as Scania. Everyone else decides whether their company shows up.
          Empty seats are played by 🤖 bots.
        </p>
        <ul className={ui.seats}>
          {room.seats.map((s) => {
            const isMine = !!me && s.playerId === me.id;
            const driver = s.key === 'scania';
            const blocked = (!!s.playerId && !isMine) || driver || host;
            return (
              <li key={s.key}>
                <button
                  type="button"
                  className={isMine ? ui.seatMine : blocked ? ui.seatTaken : ui.seat}
                  disabled={blocked && !isMine}
                  aria-pressed={isMine}
                  onClick={() => (isMine ? undefined : void claim(s.key))}
                >
                  <span className={ui.seatEmoji} aria-hidden="true">
                    {emojiFor(s.key)}
                  </span>
                  <strong>{nameFor(s.key)}</strong>
                  <span className={ui.seatWho}>
                    {driver
                      ? `🚚 ${isMine ? 'You drive' : `${room.hostName} drives`}`
                      : s.playerId
                        ? isMine
                          ? 'You'
                          : s.nickname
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

      {mine && mine.key !== 'scania' && (
        <p className={ui.secret}>
          <span aria-hidden="true">🤫</span> Your secret aim: {SECRET_AIM[objectiveFor(mine.key)]}
        </p>
      )}

      {host ? (
        <button
          type="button"
          className={styles.play}
          disabled={starting}
          onClick={async () => {
            setStarting(true);
            try {
              const { runId } = await startRoom(identity, room);
              onPlaying({ ...room, status: 'playing' }, runId);
            } catch (e) {
              setError(message(e));
              setStarting(false);
            }
          }}
        >
          ▶ Start ({people} {people === 1 ? 'person' : 'people'})
        </button>
      ) : (
        <p className={styles.askHint}>{room.hostName} starts the game.</p>
      )}

      <p className={styles.extra}>
        No seat? Watch on the{' '}
        <a href={`/play/#present=${room.code}`} target="_blank" rel="noreferrer">
          📺 big screen
        </a>
        .
      </p>

      <div className={ui.row}>
        {mine && !host && (
          <button
            type="button"
            className={styles.linkButton}
            onClick={() => void api.leaveSeat(room.id).catch(() => {})}
          >
            Leave my seat
          </button>
        )}
        <button
          type="button"
          className={styles.linkButton}
          onClick={() => {
            // A host leaving closes the lobby; anyone else just stands up.
            void (host ? api.endRoom(room.id) : api.leaveSeat(room.id)).catch(() => {});
            onLeave();
          }}
        >
          {host ? '✕ Close the room' : '← Leave the room'}
        </button>
      </div>
    </main>
  );
}
