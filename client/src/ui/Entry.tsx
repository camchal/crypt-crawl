import { useState } from "react";
import { PARTY } from "@crypt-crawl/shared";
import type { GameStore } from "../state/store.js";
import type { GameActions } from "../state/useGame.js";
import { Centered } from "./App.js";

/** Name entry + create/join room. */
export function Entry({ store, actions }: { store: GameStore; actions: GameActions }) {
  const [name, setName] = useState("");
  const [joinCode, setJoinCode] = useState("");
  return (
    <Centered>
      <h1>Crypt Crawl</h1>
      <p className="tagline">A haunted first-person crypt. One of you will turn.</p>
      <input
        className="field"
        placeholder="Your name"
        value={name}
        maxLength={PARTY.NAME_MAX_LENGTH}
        onChange={(e) => setName(e.target.value)}
      />
      <button className="btn" disabled={!name.trim()} onClick={() => actions.createRoom(name.trim())}>
        Create room
      </button>
      <div className="divider">or</div>
      <input
        className="field"
        placeholder="Room code"
        value={joinCode}
        maxLength={PARTY.ROOM_CODE_LENGTH}
        onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
      />
      <button
        className="btn"
        disabled={!name.trim() || joinCode.length !== PARTY.ROOM_CODE_LENGTH}
        onClick={() => actions.joinRoom(joinCode, name.trim())}
      >
        Join room
      </button>
      {store.error && <p className="error">{store.error}</p>}
    </Centered>
  );
}
