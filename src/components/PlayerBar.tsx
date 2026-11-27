import { Show, lazy, type JSX } from "solid-js";
import { config } from "@config";
import {
  markQueueEdited,
  navStore,
  playPrev,
  playerStore,
  queueStore,
  setNavStore,
  setQueueStore,
  setPlayerStore,
  setVolume,
  t,
  toggleMute,
} from "@stores";
import { convertSStoHHMMSS, shuffle } from "@utils";
import {
  LikeButton,
  MediaDetails,
  PlayButton,
  PlayNextButton,
} from "./MediaPartials";

const MediaArtwork = lazy(
  () => import("@components/MediaPartials/MediaArtwork"),
);

/** Wide-shell bottom player bar with transport and volume controls. */
export default function PlayerBar() {
  return (
    <Show
      when={
        !navStore.player.state &&
        (playerStore.playbackState !== "none" || Boolean(playerStore.stream.id))
      }
    >
      <footer
        class="app-player-bar"
        aria-label={t("queue_now_playing")}
        onclick={(e) => {
          if (!(e.target as HTMLElement).closest("button, i, a, input")) {
            setNavStore("player", "state", true);
          }
        }}
      >
        <div class="bar-track">
          <Show when={config.loadImage}>
            <MediaArtwork />
          </Show>
          <MediaDetails idPrefix="bar" />
          <LikeButton />
        </div>

        <div class="bar-center">
          <div class="bar-controls">
            <button
              type="button"
              class="bar-shuffle"
              aria-label={t("queue_shuffle")}
              disabled={!queueStore.list.length}
              onclick={() => {
                setQueueStore("list", (list) => shuffle([...list]));
                markQueueEdited();
              }}
            >
              <i class="ri-shuffle-line"></i>
            </button>
            <button
              type="button"
              class="bar-previous"
              aria-label={t("player_play_previous")}
              onclick={() => playPrev()}
            >
              <i class="ri-skip-back-fill"></i>
            </button>
            <PlayButton id="barPlayButton" />
            <Show when={queueStore.list.length}>
              <PlayNextButton />
            </Show>
            <button
              type="button"
              class="bar-repeat"
              classList={{ on: playerStore.loop }}
              aria-label={t("player_loop")}
              onclick={() => {
                const loop = !playerStore.loop;
                playerStore.audio.loop = loop;
                setPlayerStore("loop", loop);
              }}
            >
              <i class="ri-repeat-2-line"></i>
            </button>
          </div>
          <div class="bar-seek">
            <span>{convertSStoHHMMSS(playerStore.currentTime)}</span>
            <input
              type="range"
              min="0"
              max={playerStore.fullDuration || 0}
              step="1"
              value={playerStore.currentTime}
              style={{
                "--range-progress": `${
                  (playerStore.currentTime / (playerStore.fullDuration || 1)) *
                  100
                }%`,
              } as JSX.CSSProperties}
              aria-label={`${t("player_seek_backward")} / ${t("player_seek_forward")}`}
              oninput={(e) => {
                const currentTime = Number(e.currentTarget.value);
                playerStore.audio.currentTime = currentTime;
                setPlayerStore("currentTime", currentTime);
              }}
            />
            <span>{convertSStoHHMMSS(playerStore.fullDuration)}</span>
          </div>
        </div>

        <div class="bar-volume">
          <button
            type="button"
            aria-label={t("guide_shortcut_mute")}
            onclick={() => toggleMute()}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="1.8"
              aria-hidden="true"
            >
              <path d="M4 9v6h4l5 4V5L8 9z"></path>
              <path d="M16 9a4 4 0 0 1 0 6M19 6a8 8 0 0 1 0 12"></path>
            </svg>
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={playerStore.volume}
            style={{
              "--range-progress": `${playerStore.volume * 100}%`,
            } as JSX.CSSProperties}
            aria-label={t("guide_shortcut_volume_up")}
            oninput={(e) => setVolume(Number(e.currentTarget.value))}
          />
        </div>

        <button
          type="button"
          class="bar-expand"
          aria-label={t("shell_open_player")}
          onclick={() => setNavStore("player", "state", true)}
        >
          <i class="ri-arrow-up-s-line"></i>
        </button>
      </footer>
    </Show>
  );
}
