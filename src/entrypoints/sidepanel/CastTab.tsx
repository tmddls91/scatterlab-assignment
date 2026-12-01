import { useState } from "react";
import { buildCast } from "@/core/panel";
import { relativeTime } from "@/core/text";
import type { RoomRecord } from "@/core/types";
import { Avatar } from "@/ui/Avatar";

export function CastTab({ record }: { record: RoomRecord }) {
  const [openName, setOpenName] = useState<string | null>(null);
  const cast = buildCast(record);
  const now = new Date();

  if (cast.length === 0) {
    return <p className="panel-notice">아직 등장한 인물이 없어요</p>;
  }

  return (
    <ul className="cast-list">
      {cast.map((member) => {
        const isOpen = member.name === openName;
        return (
          <li key={member.name} className="cast-item">
            <button
              type="button"
              className="cast-row"
              aria-expanded={isOpen}
              onClick={() => setOpenName(isOpen ? null : member.name)}
            >
              <Avatar name={member.name} imageUrl={member.imageUrl} />
              <span className="cast-summary">
                <span className="cast-name">{member.name}</span>
                <span className="cast-meta">
                  대사 {member.lineCount}회 · {relativeTime(member.lastSeenAt, now)}
                </span>
                <span className="cast-last-line">{member.lastLine}</span>
              </span>
            </button>

            {isOpen && (
              <ol className="cast-lines">
                {member.recentLines.map((line, index) => (
                  <li key={index}>{line.text}</li>
                ))}
              </ol>
            )}
          </li>
        );
      })}
    </ul>
  );
}
