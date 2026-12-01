import { useState } from "react";
import type { RuleRecap } from "@/core/recap-rule";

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

// 이미지가 없거나 불러오지 못하면 이름 첫 글자를 보여준다.
function Avatar({ name, imageUrl }: { name: string; imageUrl: string | null }) {
  const [failed, setFailed] = useState(false);

  if (imageUrl === null || failed) {
    return (
      <span className="recap-avatar" aria-hidden="true">
        {Array.from(name)[0]}
      </span>
    );
  }
  // zeta가 응답에 담아 준 주소를 그대로 표시
  return <img className="recap-avatar" src={imageUrl} alt="" onError={() => setFailed(true)} />;
}
