import type { RuleRecap } from "@/core/recap-rule";
import { AiRecapSection } from "./AiRecapSection";
import { Avatar } from "./Avatar";
import type { AiView } from "./useAiRecap";

// 리캡 카드와 사이드패널이 함께 쓰는 리캡 본문
// AI 리캡은 있으면 위에 얹고, 결정적 리캡은 AI가 있든 없든 항상 그린다.
export function RecapView({ recap, ai }: { recap: RuleRecap; ai: AiView }) {
  const { presentCast, lastScene, myRecentActions } = recap;

  return (
    <div className="recap">
      <AiRecapSection view={ai} />

      {presentCast.length > 0 && (
        <section className="recap-group">
          <h3 className="recap-label">함께 있던 인물</h3>
          <ul className="recap-cast">
            {presentCast.map((character) => (
              <li key={character.name} className="recap-cast-item">
                <Avatar name={character.name} imageUrl={character.imageUrl} />
                {character.name}
              </li>
            ))}
          </ul>
        </section>
      )}

      {lastScene && (
        <section className="recap-group">
          <h3 className="recap-label">마지막 장면</h3>
          <p className="recap-scene">{lastScene.text}</p>
        </section>
      )}

      {myRecentActions.length > 0 && (
        <section className="recap-group">
          <h3 className="recap-label">내가 한 최근 행동</h3>
          <ul className="recap-actions">
            {myRecentActions.map((action) => (
              <li key={action.time}>{action.text}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
