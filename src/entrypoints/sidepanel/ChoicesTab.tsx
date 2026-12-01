import { listMyChoices } from "@/core/panel";
import { formatDateTime } from "@/core/text";
import type { RoomRecord } from "@/core/types";

export function ChoicesTab({ record }: { record: RoomRecord }) {
  const choices = listMyChoices(record);

  if (choices.length === 0) {
    return <p className="panel-notice">아직 내가 보낸 메시지가 없어요</p>;
  }

  return (
    <ol className="choice-list">
      {choices.map((choice) => (
        <li key={choice.id} className="choice-item">
          <time className="choice-time" dateTime={choice.time}>
            {formatDateTime(choice.time)}
          </time>
          <p className="choice-text">{choice.text}</p>
        </li>
      ))}
    </ol>
  );
}
