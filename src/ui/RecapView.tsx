import type { RuleRecap } from "@/core/recap-rule";
import { Avatar } from "./Avatar";

// 리캡 카드와 사이드패널이 함께 쓰는 리캡 본문
export function RecapView({ recap }: { recap: RuleRecap }) {
  const { presentCast, lastScene, myRecentActions } = recap;

  return (
    <div className="recap">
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
