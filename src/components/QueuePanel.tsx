import { For, Show, lazy } from "solid-js";
import { config } from "@config";
import {
  playerStore,
  queueStore,
  t,
  totalQueueDuration,
} from "@stores";
import StreamItem from "./StreamItem";
import { MediaDetails, PlayButton } from "./MediaPartials";

const MediaArtwork = lazy(
  () => import("@components/MediaPartials/MediaArtwork"),
);

/** Persistent queue side panel of the wide shell. */
export default function QueuePanel() {
  return (
    <aside class="app-queue-panel" aria-label={t("nav_queue")}>
      <header class="queue-panel-header">
        <p class="queue-panel-title truncate">{t("nav_queue")}</p>
        <Show when={queueStore.list.length}>
          <span class="queue-panel-duration">
            {totalQueueDuration(queueStore.list)}
          </span>
        </Show>
      </header>

      <Show when={playerStore.stream.id}>
        <div class="queue-now">
          <div class="queue-now-label">{t("queue_now_playing")}</div>
          <div class="queue-now-item">
            <Show when={config.loadImage}>
              <MediaArtwork />
            </Show>
            <MediaDetails idPrefix="queue" />
            <PlayButton id="queuePlayButton" />
          </div>
        </div>
      </Show>

      <div class="queue-upnext-label">{t("nav_queue")}</div>
      <div class="queue-panel-list">
        <Show
          when={queueStore.list.length}
          fallback={
            <div class="queue-empty">
              <p class="fallback">{t("queue_empty")}</p>
            </div>
          }
        >
          <For each={queueStore.list}>
            {(item) => (
              <StreamItem
                id={item.id}
                title={item.title}
                author={item.author}
                duration={item.duration}
                authorId={item.authorId}
                type="video"
                context={item.context}
                inQueue={true}
                playing={playerStore.stream.id === item.id}
              />
            )}
          </For>
        </Show>
      </div>
    </aside>
  );
}
