import { Show, lazy } from "solid-js";
import { config } from "@config";
import {
  navStore,
  playPrev,
  playerStore,
  queueStore,
  setNavStore,
  setVolume,
  t,
  toggleMute,
} from "@stores";
import { convertSStoHHMMSS } from "@utils";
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
        <progress
          value={(playerStore.currentTime / playerStore.fullDuration) || 0}
        ></progress>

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
          </div>
          <div class="bar-time">
            <span>{convertSStoHHMMSS(playerStore.currentTime)}</span>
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
