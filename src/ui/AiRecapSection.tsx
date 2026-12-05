import { useState } from "react";
import { splitPreviewSegments } from "@/core/text";
import type { AiErrorCode } from "@/core/types";
import type { AiRecap, AiView } from "./useAiRecap";

// NO_KEY는 화면에 오류로 보여주지 않는다(AI를 켜지 않은 것은 오류가 아님)
const ERROR_TEXT: Record<AiErrorCode, string | null> = {
  NO_KEY: null,
  NO_STORY: "내가 보낸 메시지가 있어야 AI 리캡을 만들 수 있어요",
  INVALID_KEY: "AI 키를 확인해 주세요",
  ACCESS_DENIED: "AI 키의 권한이나 결제 상태를 확인해 주세요",
  RATE_LIMITED: "AI 사용 한도에 걸려 기본 리캡을 보여줘요",
  UNAVAILABLE: "AI 서버가 혼잡해요. 잠시 후 다시 시도해 주세요",
  INVALID_OUTPUT: "AI 요약이 근거를 충분히 대지 못해 기본 리캡을 보여줘요",
  NETWORK: "AI 리캡을 불러오지 못했어요",
};

// 결정적 리캡 위에 얹는 AI 리캡 자리. 그릴 것이 없으면 아무것도 그리지 않는다.
export function AiRecapSection({ view }: { view: AiView }) {
  if (view.state === "loading") return <p className="ai-status">AI 리캡을 만드는 중…</p>;
  if (view.state === "ready") {
    return (
      <>
        {view.refreshFailed && (
          <p className="ai-status">AI 리캡을 새로 만들지 못해 이전 리캡을 보여줘요</p>
        )}
        <AiLines recap={view.recap} />
      </>
    );
  }
  if (view.state === "error") {
    const text = ERROR_TEXT[view.code];
    return text === null ? null : <p className="ai-status">{text}</p>;
  }
  return null;
}

function AiLines({ recap }: { recap: AiRecap }) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <section className="ai-recap">
      <h3 className="ai-title">{recap.episodeTitle}</h3>
      <ul className="ai-lines">
        {recap.lines.map((line, index) => {
          const isOpen = index === openIndex;
          return (
            // 줄 전체에 마우스를 올리거나 포커스하면 근거 원문을 줄 아래에 펼친다.
            <li
              key={index}
              onMouseEnter={() => setOpenIndex(index)}
              onMouseLeave={() => setOpenIndex(null)}
            >
              <button
                type="button"
                className="ai-line"
                aria-expanded={isOpen}
                onFocus={() => setOpenIndex(index)}
                onBlur={() => setOpenIndex(null)}
              >
                {line.text}
              </button>
              {isOpen && (
                <ul className="ai-sources">
                  {line.refs.map((ref) => {
                    const source = recap.refs[ref];
                    if (source === undefined) return null;
                    return (
                      <li key={ref}>
                        {source.speaker !== null && `${source.speaker}: `}
                        {splitPreviewSegments(source.text).map((segment, segmentIndex) =>
                          segment.kind === "narration" ? (
                            <em key={segmentIndex} className="ai-source-narration">
                              {segment.text}{" "}
                            </em>
                          ) : (
                            <span key={segmentIndex}>{segment.text} </span>
                          ),
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
