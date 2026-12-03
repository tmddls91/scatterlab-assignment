import { useState, type ReactNode } from "react";
import { buildRuleRecap, type RuleRecap } from "@/core/recap-rule";
import {
  DEFAULT_SETTINGS,
  isAiEnabled,
  roomKey,
  SETTINGS_KEY,
  statusKey,
  type CollectStatus,
  type RoomRecord,
  type Settings,
} from "@/core/types";
import { RecapView } from "@/ui/RecapView";
import { useAiRecap } from "@/ui/useAiRecap";
import { useStored } from "@/ui/useStored";
import { CastTab } from "./CastTab";
import { ChoicesTab } from "./ChoicesTab";
import { useActiveRoomId } from "./hooks";

type TabProps = { record: RoomRecord; recap: RuleRecap };

// 탭을 더하려면 여기에 한 줄을 추가
const TABS: { id: string; label: string; render: (props: TabProps) => ReactNode }[] = [
  { id: "recap", label: "지난 이야기", render: (props) => <RecapTab {...props} /> },
  { id: "cast", label: "인물", render: ({ record }) => <CastTab record={record} /> },
  { id: "choices", label: "내 선택 기록", render: ({ record }) => <ChoicesTab record={record} /> },
];

export function App() {
  const roomId = useActiveRoomId();
  const room = useStored<RoomRecord>(roomId === null ? null : roomKey(roomId));
  // 지금 보는 방의 수집 상태만 본다.
  const status = useStored<CollectStatus>(roomId === null ? null : statusKey(roomId));

  if (roomId === null) {
    return <p className="panel-notice">zeta 대화방을 열면 이야기가 여기에 모여요</p>;
  }
  // 저장소를 읽는 동안에는 빈 상태 문구가 잠깐 비치지 않게 아무것도 그리지 않는다.
  if (room.loading) return null;

  const record = room.value;
  const recap = record ? buildRuleRecap(record) : null;

  return (
    <main className="panel">
      {status.value?.state === "halted" && (
        <p className="panel-warning" role="alert">
          zeta 화면 구조가 바뀌어 수집을 멈췄어요. zeta 이용에는 영향이 없어요. 새로고침하면 다시
          시도해요.
        </p>
      )}
      {record && recap ? (
        // 방이 바뀌면 탭 선택과 펼친 인물을 처음 상태로 되돌린다.
        <RoomView key={roomId} record={record} recap={recap} />
      ) : (
        <p className="panel-notice">
          아직 모은 이야기가 없어요. 대화를 이어가거나 위로 스크롤하면 모여요
        </p>
      )}
    </main>
  );
}

function RoomView({ record, recap }: TabProps) {
  const [selectedId, setSelectedId] = useState("recap");
  const selected = TABS.find((tab) => tab.id === selectedId);
  const messageCount = Object.keys(record.messages).length;

  return (
    <>
      <header className="panel-header">
        <h1 className="panel-title">{record.plotName ?? "대화방"}</h1>
        <p className="panel-status">이 방에서 모은 메시지 {messageCount}개</p>
      </header>

      <div className="panel-tabs" role="tablist">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`tab-${tab.id}`}
            aria-controls="panel-content"
            aria-selected={tab.id === selectedId}
            className="panel-tab"
            onClick={() => setSelectedId(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section
        id="panel-content"
        className="panel-content"
        role="tabpanel"
        aria-labelledby={`tab-${selectedId}`}
      >
        {selected?.render({ record, recap })}
      </section>
    </>
  );
}

function RecapTab({ record, recap }: TabProps) {
  const settings = useStored<Partial<Settings>>(SETTINGS_KEY);
  const aiEnabled = isAiEnabled({ ...DEFAULT_SETTINGS, ...settings.value });
  const ai = useAiRecap(record.roomId, aiEnabled);

  return (
    <>
      <RecapView recap={recap} ai={ai.view} />
      {settings.loading ? null : aiEnabled ? (
        <p className="panel-hint">
          <button
            type="button"
            className="panel-button"
            disabled={ai.view.state === "loading"}
            onClick={() => void ai.request(true)}
          >
            {ai.view.state === "none" ? "AI 리캡 만들기" : "다시 만들기"}
          </button>
        </p>
      ) : (
        <p className="panel-hint">
          설정에서 AI 리캡을 켤 수 있어요.{" "}
          <button
            type="button"
            className="panel-link"
            onClick={() => void browser.runtime.openOptionsPage()}
          >
            설정 열기
          </button>
        </p>
      )}
    </>
  );
}
