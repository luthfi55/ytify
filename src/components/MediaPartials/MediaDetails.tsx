import { playerStore } from "@stores";
import { hostResolver } from "@utils";

export default function(props: { idPrefix?: string }) {

  return (
    <div class="mediaDetails">
      <a
        id={props.idPrefix ? `${props.idPrefix}-title` : "title"}
        href={hostResolver(`/watch?v=${playerStore.stream.id}`)}
        target="_blank"
      >{
          playerStore.status ||
          playerStore.stream.title
        }</a>
      <p id={props.idPrefix ? `${props.idPrefix}-author` : "author"}>{playerStore.stream.author?.replace('- Topic', '') ?? ''}</p>
    </div>
  );

}
