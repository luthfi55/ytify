import { For, Show } from "solid-js";
import {
  playerStore,
  queueStore,
  t,
  totalQueueDuration,
} from "@stores";
import StreamItem from "./StreamItem";

/**
 * Persistent queue side panel of the wide shell. Compact mirror of the
 * Queue view: click a row to play it, drag/remove via the Queue view.
 */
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
      <div class="queue-panel-list">
        <Show
          when={queueStore.list.length}
          fallback={
            <div>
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
