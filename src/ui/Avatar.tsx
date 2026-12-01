import { useState } from "react";

// 이미지가 없거나 불러오지 못하면 이름 첫 글자를 보여준다.
export function Avatar({ name, imageUrl }: { name: string; imageUrl: string | null }) {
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
