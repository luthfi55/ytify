import { Show, lazy } from "solid-js";
import { config } from "@config";
import {
  navStore,
  playerStore,
  queueStore,
  setNavStore,
  t,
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

/**
 * Wide shell bottom player bar. Clicking the info area expands the
 * full Player as an overlay (navStore.player.state), mirroring how the
 * portrait miniplayer scrolls to the player panel.
 */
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
          if (!(e.target as HTMLElement).closest("button, i, a")) {
            setNavStore("player", "state", true);
          }
        }}
      >
        <progress
          value={(playerStore.currentTime / playerStore.fullDuration) || 0}
        ></progress>
        <Show when={config.loadImage}>
          <MediaArtwork />
        </Show>
        <MediaDetails idPrefix="bar" />
        <span class="bar-time">
          {convertSStoHHMMSS(playerStore.currentTime)} /{" "}
          {convertSStoHHMMSS(playerStore.fullDuration)}
        </span>
        <PlayButton />
        <Show when={queueStore.list.length} fallback={<LikeButton />}>
          <PlayNextButton />
        </Show>
        <button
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
