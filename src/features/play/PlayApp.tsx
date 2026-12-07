import { useCallback, useEffect, useMemo, useState } from 'react';
import { options } from '../../content/options';
import type { Option } from '../../domain/types';
import { SystemMap } from '../system-map';
import { CompanyView } from './CompanyView';
import { Drive, type DriveResult } from './Drive';
import type { Mode } from './engine';
import type { LiveLink, Who } from './live';
import { createRoom, LobbyScreen, optionById, RoomsScreen } from './Lobby';
import { Presenter } from './Presenter';
import { RoomCards, RoomDone, RoomReady } from './Room';
import { getPlayer } from './rooms/player';
import { rooms } from './rooms/local';
import { makeCode, normaliseCode, seatOf, type Room } from './rooms/service';
import { sfx } from './sfx';
import { buildTown } from './town';
import styles from './Play.module.css';

// Truck Town: a drive-around game made from the system map. Separate from the main
// four-screen journey and served at /play/.
//
// Two ways in. "Play" is the simple game: drive, deliver, build roads. "Who shows up?"
// is the provotype for a room: the audience holds the companies' cards and decides, at
// every drop-off, whether their company shows up for Scania's new future.

type Screen =
  | { name: 'start' }
  | { name: 'pick'; mode: Mode }
  | { name: 'ready'; option: Option }
  | { name: 'cards'; option: Option }
  | { name: 'drive'; option: Option; mode: Mode; run: number; bots: boolean; code: string }
  | { name: 'done'; option: Option; stars: number }
  | {
      name: 'roomDone';
      option: Option;
      result: DriveResult;
      runId?: string;
      team?: string;
      again: boolean;
      finishedAt: number;
    }
  // Rooms, each on their own screen (N16), and the big screen (N22).
  | { name: 'rooms'; code?: string }
  | { name: 'newRoom' }
  | { name: 'lobby'; code: string }
  | { name: 'online'; room: Room }
  | { name: 'present'; code: string };

/** Links into the game: #join=ABCD opens a room's lobby, #present=ABCD its big screen. */
export function screenFromHash(hash: string): Screen {
  const m = /^#(join|present)=([A-Za-z]{4})$/.exec(hash);
  if (!m) return { name: 'start' };
  const code = normaliseCode(m[2]);
  if (m[1] === 'present') return { name: 'present', code };
  return getPlayer().name ? { name: 'lobby', code } : { name: 'rooms', code };
}

function setHash(hash: string) {
  if (window.location.hash === hash) return;
  window.history.replaceState(null, '', hash ? `#${hash}` : window.location.pathname);
}

const links = new Map<string, LiveLink>();

/** The driving screen's line to a room: snapshots out, company answers in. One per code. */
function linkFor(code: string): LiveLink {
  let link = links.get(code);
  if (!link) {
    const svc = rooms();
    link = {
      code,
      publish: (snap) => svc.publish(code, snap),
      onAnswer: (cb) => svc.watchAnswers(code, cb),
    };
    links.set(code, link);
  }
  return link;
}

/** A friendly name and picture for each strategy's town. */
const TOWN_LOOK: Record<string, { emoji: string; kid: string; color: string }> = {
  'better-freight-utilisation': { emoji: '🚚', kid: 'Fill up every truck', color: '#4dabf7' },
  'multimodal-logistics': { emoji: '🚆', kid: 'Trucks and trains together', color: '#20c997' },
  'flexible-freight-demand': { emoji: '⏰', kid: 'Deliver at smart times', color: '#ffa94d' },
  'circular-vehicle-lifecycle': { emoji: '♻️', kid: 'Fix it, reuse it', color: '#b197fc' },
};

export function PlayApp() {
  const [screen, setScreen] = useState<Screen>(() => screenFromHash(window.location.hash));
  // Each screen starts at the top.
  useEffect(() => {
    window.scrollTo?.(0, 0);
  }, [screen.name]);
  // A room's lobby keeps its code in the address, so a reload finds the same seat again.
  useEffect(() => {
    if (screen.name === 'lobby' || screen.name === 'online')
      setHash(`join=${screen.name === 'lobby' ? screen.code : screen.room.code}`);
    else if (screen.name === 'present') setHash(`present=${screen.code}`);
    else setHash('');
  }, [screen]);
  const drive = (option: Option, mode: Mode, bots = false) =>
    setScreen({ name: 'drive', option, mode, run: Date.now(), bots, code: makeCode() });
  const onPlaying = useCallback((room: Room) => setScreen({ name: 'online', room }), []);

  switch (screen.name) {
    case 'start':
      return (
        <Start
          onPlay={() => setScreen({ name: 'pick', mode: 'play' })}
          onRoom={() => setScreen({ name: 'pick', mode: 'room' })}
          onRooms={() => setScreen({ name: 'rooms' })}
        />
      );
    case 'rooms':
      return (
        <RoomsScreen
          initialCode={screen.code}
          onCreate={() => setScreen({ name: 'newRoom' })}
          onJoin={(code) => setScreen({ name: 'lobby', code })}
          onBack={() => setScreen({ name: 'start' })}
        />
      );
    case 'newRoom':
      return (
        <Pick
          room
          title="Which future does your room play?"
          onBack={() => setScreen({ name: 'rooms' })}
          onPick={(option) =>
            void createRoom(option.id).then((code) => setScreen({ name: 'lobby', code }))
          }
        />
      );
    case 'lobby':
      return (
        <LobbyScreen
          code={screen.code}
          onPlaying={onPlaying}
          onLeave={() => setScreen({ name: 'rooms' })}
        />
      );
    case 'online':
      return (
        <OnlineGame
          room={screen.room}
          onDone={(result) => {
            const option = optionById(screen.room.optionId)!;
            setScreen({
              name: 'roomDone',
              option,
              result,
              runId: `${screen.room.code}-${screen.room.createdAt}`,
              team: `Room ${screen.room.code}`,
              again: false,
              finishedAt: Date.now(),
            });
          }}
          onLeave={() => setScreen({ name: 'start' })}
        />
      );
    case 'present':
      return <Presenter code={screen.code} />;
    case 'pick':
      return (
        <Pick
          room={screen.mode === 'room'}
          onBack={() => setScreen({ name: 'start' })}
          onPick={(option) =>
            screen.mode === 'room' ? setScreen({ name: 'ready', option }) : drive(option, 'play')
          }
        />
      );
    case 'ready':
      return (
        <RoomReady
          option={screen.option}
          onStart={(bots) => drive(screen.option, 'room', bots)}
          onCards={() => setScreen({ name: 'cards', option: screen.option })}
          onBack={() => setScreen({ name: 'pick', mode: 'room' })}
        />
      );
    case 'cards':
      return (
        <RoomCards
          option={screen.option}
          onBack={() => setScreen({ name: 'ready', option: screen.option })}
        />
      );
    case 'drive':
      return (
        <DriveScreen
          key={screen.run}
          option={screen.option}
          mode={screen.mode}
          bots={screen.bots}
          onHome={() =>
            setScreen(
              screen.mode === 'room'
                ? { name: 'ready', option: screen.option }
                : { name: 'pick', mode: 'play' },
            )
          }
          link={screen.mode === 'room' ? linkFor(screen.code) : undefined}
          onDone={(result) =>
            setScreen(
              screen.mode === 'room'
                ? {
                    name: 'roomDone',
                    option: screen.option,
                    result,
                    runId: `${screen.code}-${screen.run}`,
                    team: `Room ${screen.code}`,
                    again: true,
                    finishedAt: Date.now(),
                  }
                : { name: 'done', option: screen.option, stars: result.stars },
            )
          }
        />
      );
    case 'roomDone':
      return (
        <RoomDone
          option={screen.option}
          result={screen.result}
          runId={screen.runId}
          team={screen.team}
          finishedAt={screen.finishedAt}
          onAgain={
            screen.again ? () => drive(screen.option, 'room', screen.result.bots) : undefined
          }
          onHome={() => setScreen({ name: 'start' })}
        />
      );
    case 'done':
      return (
        <Done
          option={screen.option}
          stars={screen.stars}
          onAgain={() => drive(screen.option, 'play')}
          onPick={() => setScreen({ name: 'pick', mode: 'play' })}
        />
      );
  }
}

function Start({
  onPlay,
  onRoom,
  onRooms,
}: {
  onPlay: () => void;
  onRoom: () => void;
  onRooms: () => void;
}) {
  return (
    <main className={styles.menu}>
      <h1 className={styles.title}>
        <span aria-hidden="true">🚚 </span>Truck Town
      </h1>
      <p className={styles.lead}>Drive the truck. Deliver the boxes. Build new roads!</p>

      <ol className={styles.howTo} aria-label="How to play">
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            🚚
          </span>
          <strong>Drive</strong>
          <span>Arrow keys, or hold your finger where you want to go</span>
        </li>
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            📦
          </span>
          <strong>Grab the box</strong>
          <span>at the glowing place</span>
        </li>
        <li className={styles.howStep}>
          <span className={styles.howEmoji} aria-hidden="true">
            ⬇️
          </span>
          <strong>Drop it off</strong>
          <span>Follow the yellow arrow</span>
        </li>
      </ol>
      <p className={styles.extra}>Grab ⭐ on the way. Press 📯 to honk!</p>

      <button
        type="button"
        className={styles.play}
        onClick={() => {
          sfx.pickup();
          onPlay();
        }}
      >
        ▶ Play
      </button>
      <button type="button" className={styles.roomEntry} onClick={onRoom}>
        👥 Who shows up? <span>Play it with a room, on one screen</span>
      </button>
      <button type="button" className={styles.roomEntry} onClick={onRooms}>
        🌐 Rooms <span>Each player on their own screen</span>
      </button>
      <a className={styles.back} href="/">
        Back to the main game
      </a>
    </main>
  );
}

function Pick({
  room,
  title,
  onPick,
  onBack,
}: {
  room: boolean;
  title?: string;
  onPick: (o: Option) => void;
  onBack: () => void;
}) {
  return (
    <main className={styles.menu}>
      <h1 className={styles.subtitle}>
        {title ?? (room ? 'Which future does Scania try?' : 'Pick a town')}
      </h1>
      <ul className={styles.towns}>
        {options.map((o) => {
          const look = TOWN_LOOK[o.id] ?? { emoji: '🏙️', kid: o.title, color: '#adb5bd' };
          return (
            <li key={o.id}>
              <button
                type="button"
                className={styles.town}
                style={{ '--town': look.color } as React.CSSProperties}
                onClick={() => {
                  sfx.pickup();
                  onPick(o);
                }}
              >
                <span className={styles.townEmoji} aria-hidden="true">
                  {look.emoji}
                </span>
                <strong className={styles.townKid}>{look.kid}</strong>
                <span className={styles.townReal}>{o.title}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className={styles.linkButton} onClick={onBack}>
        ← Back
      </button>
    </main>
  );
}

function DriveScreen({
  option,
  mode,
  bots,
  link,
  seat,
  onHome,
  onDone,
}: {
  option: Option;
  mode: Mode;
  bots: boolean;
  link?: LiveLink;
  seat?: (actorId: string) => Who;
  onHome: () => void;
  onDone: (result: DriveResult) => void;
}) {
  const town = useMemo(() => buildTown(option), [option]);
  return (
    <Drive
      town={town}
      mode={mode}
      bots={bots}
      link={link}
      seat={seat}
      onHome={onHome}
      onDone={onDone}
    />
  );
}

/** A room's game on this device: Scania drives, a company answers, anyone else watches. */
function OnlineGame({
  room,
  onDone,
  onLeave,
}: {
  room: Room;
  onDone: (result: DriveResult) => void;
  onLeave: () => void;
}) {
  const me = useMemo(() => getPlayer(), []);
  const mine = seatOf(room, me.id);
  const option = optionById(room.optionId)!;
  const link = useMemo(() => linkFor(room.code), [room.code]);
  const seat = useCallback(
    (actorId: string): Who => {
      const s = room.seats.find((x) => x.actorId === actorId);
      if (!s?.playerId) return 'bot';
      return s.playerId === me.id ? 'here' : 'remote';
    },
    [room, me.id],
  );
  if (!mine) return <Presenter code={room.code} />;
  if (mine.actorId !== 'scania')
    return <CompanyView room={room} actorId={mine.actorId} onLeave={onLeave} />;
  return (
    <DriveScreen
      option={option}
      mode="room"
      bots={room.seats.some((s) => !s.playerId)}
      link={link}
      seat={seat}
      onHome={onLeave}
      onDone={(result) => {
        void rooms().finish(room.code);
        onDone(result);
      }}
    />
  );
}

function Done({
  option,
  stars,
  onAgain,
  onPick,
}: {
  option: Option;
  stars: number;
  onAgain: () => void;
  onPick: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const town = useMemo(() => buildTown(option), [option]);
  return (
    <main className={styles.menu}>
      <h1 className={styles.title}>
        <span aria-hidden="true">🎉 </span>You did it!
      </h1>
      <p className={styles.lead}>
        {town.missions.length} boxes delivered · ⭐ {stars}
      </p>
      <section className={styles.mapCard} aria-labelledby="done-map">
        <h2 id="done-map" className={styles.mapTitle}>
          The new {option.title} map you built
        </h2>
        <SystemMap
          option={option}
          actions={option.actions}
          selectedNodeId={selected}
          onSelectNode={setSelected}
        />
      </section>
      <div className={styles.doneButtons}>
        <button type="button" className={styles.play} onClick={onAgain}>
          ↻ Play again
        </button>
        <button type="button" className={styles.secondary} onClick={onPick}>
          🏙️ Another town
        </button>
      </div>
    </main>
  );
}
