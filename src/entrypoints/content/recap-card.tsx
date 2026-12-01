import { useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ContentScriptContext, ShadowRootContentScriptUi } from "#imports";
import type { RuleRecap } from "@/core/recap-rule";
import { relativeTime } from "@/core/text";
import tokensCss from "@/styles/tokens.css?inline";
import { RecapView } from "@/ui/RecapView";
import recapViewCss from "@/ui/recap-view.css?inline";
import { useAiRecap } from "@/ui/useAiRecap";
import cardCss from "./card.css?inline";

export type RecapCardContent = { roomId: string; recap: RuleRecap; aiEnabled: boolean };

type RecapCardProps = RecapCardContent & { onClose: () => void };

function RecapCard({ roomId, recap, aiEnabled, onClose }: RecapCardProps) {
  const ai = useAiRecap(roomId, aiEnabled);
  const requestAiRecap = ai.request;

  // 카드가 뜰 때 한 번 요청한다. 방 상태가 그대로면 background가 저장된 리캡을 다시 쓰고 Gemini를 부르지 않는다.
  useEffect(() => {
    if (aiEnabled) void requestAiRecap(false);
  }, [aiEnabled, requestAiRecap]);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [onClose]);

  return (
    <aside className="card" aria-label="지난 이야기">
      <header className="card-header">
        <h2 className="card-title">지난 이야기</h2>
        <span className="card-last-played">
          마지막 대화 {relativeTime(recap.lastPlayedAt, new Date())}
        </span>
      </header>

      <RecapView recap={recap} ai={ai.view} />

      <footer className="card-footer">
        <p className="card-hint">확장 아이콘을 누르면 인물과 내 선택 기록을 볼 수 있어요</p>
        <button type="button" className="card-close" onClick={onClose}>
          닫기
        </button>
      </footer>
    </aside>
  );
}

export type RecapCardController = {
  show(content: RecapCardContent, onClose: () => void): Promise<void>;
  hide(): void;
};

// 카드를 zeta 페이지 위에 올리고 내린다. 
export function createRecapCard(ctx: ContentScriptContext): RecapCardController {
  let mounted: ShadowRootContentScriptUi<Root> | null = null;
  let hideCount = 0;

  function hide() {
    hideCount += 1;
    mounted?.remove();
    mounted = null;
  }

  async function show(content: RecapCardContent, onClose: () => void) {
    hide();
    const hideCountAtStart = hideCount;

    const ui = await createShadowRootUi(ctx, {
      name: "zeta-recap-card",
      position: "inline",
      anchor: "body",
      css: [tokensCss, recapViewCss, cardCss].join("\n"),
      onMount(container) {
        const root = createRoot(container);
        root.render(<RecapCard {...content} onClose={onClose} />);
        return root;
      },
      onRemove(root) {
        root?.unmount();
      },
    });

    if (hideCount !== hideCountAtStart) return;
    ui.mount();
    mounted = ui;
  }

  return { show, hide };
}
