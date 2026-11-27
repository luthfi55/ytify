import { Show, lazy } from "solid-js";
import {
  queueStore,
  setQueueStore,
  groupQueueByAuthor,
  markQueueEdited,
  playerStore,
  t,
} from "@stores";
import { config } from "@config";
import StreamItem from "@components/StreamItem";

const SortableList = lazy(() => import("@modules/sortable"));

export default function () {
  return (
    <div id="queuelist">
      <div class="queue-list-head" aria-hidden="true">
        <span>#</span>
        <span>{t("nav_queue")}</span>
        <span>{t("list_sort_duration")}</span>
      </div>
      <SortableList
        items={queueStore.list}
        setItems={(items: TrackItem[]) => {
          let newList = items;
          if (config.authorGrouping) newList = groupQueueByAuthor(newList);
          setQueueStore("list", newList);
          markQueueEdited();
        }}
        idField="id"
        animation={150}
        handle=".ri-draggable"
        class="queue-sortable"
      >
        {(item: TrackItem, index) => (
          <div class="queue-row">
            <span class="queue-index" aria-hidden="true">
              <ShowPlaying id={item.id} index={index()} />
            </span>
            <StreamItem
              id={item.id}
              title={item.title}
              author={item.author}
              duration={item.duration}
              authorId={item.authorId}
              type="video"
              draggable={true}
              removeMode={queueStore.removeMode}
              context={item.context}
              inQueue={true}
              playing={playerStore.stream.id === item.id}
            />
            <span class="queue-duration">{item.duration}</span>
          </div>
        )}
      </SortableList>
    </div>
  );
}

function ShowPlaying(props: { id: string; index: number }) {
  return (
    <Show
      when={playerStore.stream.id === props.id}
      fallback={String(props.index + 1).padStart(2, "0")}
    >
      <span class="queue-playing-bars" aria-label="Playing">
        <i></i>
        <i></i>
        <i></i>
      </span>
    </Show>
  );
}
