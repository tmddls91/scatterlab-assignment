import { useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  GEMINI_KEY_KEY,
  isAiEnabled,
  SETTINGS_KEY,
  type KeyCheckRequest,
  type KeyCheckResponse,
  type Settings,
} from "@/core/types";

const HOUR_CHOICES = [1, 3, 6, 12, 24];
// 방마다 만들어지는 저장 키의 앞머리. "모두 지우기"가 이 키들을 지운다.
const STORY_KEY_PREFIXES = ["room:", "recap:", "dismissed:", "status:"];

export function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [checkingKey, setCheckingKey] = useState(false);
  const [keyMessage, setKeyMessage] = useState("");
  const [saveError, setSaveError] = useState("");
  const [dataMessage, setDataMessage] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    browser.storage.local
      .get([SETTINGS_KEY, GEMINI_KEY_KEY])
      .then((stored) => {
        setSettings({ ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] as Partial<Settings>) });
        setApiKey((stored[GEMINI_KEY_KEY] as string | undefined) ?? "");
      })
      .catch(() => setLoadFailed(true));
  }, []);

  if (loadFailed) {
    return (
      <main className="options">
        <p className="options-error" role="alert">
          설정을 불러오지 못했어요. 페이지를 새로고침해 주세요
        </p>
      </main>
    );
  }
  // 저장소를 읽는 잠깐 동안에는 기본값이 비치지 않게 아무것도 그리지 않는다.
  if (settings === null) return null;

  // 설정은 이 화면에서만 쓴다. 바꿀 항목만 받아 저장소의 최신 값에 합친다.
  // 화면이 들고 있던 예전 값으로 통째로 덮으면, 키 확인을 기다리는 동안 바꾼 동의가 되돌아간다.
  async function updateSettings(change: Partial<Settings>) {
    try {
      const stored = await browser.storage.local.get(SETTINGS_KEY);
      const latest = stored[SETTINGS_KEY] as Partial<Settings> | undefined;
      const next: Settings = { ...DEFAULT_SETTINGS, ...latest, ...change };
      await browser.storage.local.set({ [SETTINGS_KEY]: next });
      // 저장에 성공한 뒤에만 화면을 바꾼다. 실패했는데 동의가 꺼진 것처럼 보이면 안 된다.
      setSettings(next);
      setSaveError("");
    } catch {
      setSaveError("설정을 저장하지 못했어요. 다시 시도해 주세요");
    }
  }

  // 확인하는 동안에는 버튼을 막는다. 확인이 겹치면 늦게 도착한 응답이 지운 키를 되살릴 수 있다.
  async function saveAndCheckKey() {
    setCheckingKey(true);
    try {
      const trimmed = apiKey.trim();
      setApiKey(trimmed);

      if (trimmed === "") {
        await browser.storage.local.remove(GEMINI_KEY_KEY);
        await updateSettings({ hasGeminiKey: false });
        setKeyMessage("키를 지웠어요");
        return;
      }

      setKeyMessage("키를 확인하는 중…");
      const request: KeyCheckRequest = { type: "key:check", key: trimmed };
      const response: KeyCheckResponse | undefined = await browser.runtime
        .sendMessage(request)
        .catch(() => undefined);

      // 확인에 실패한 키는 저장하지 않는다. 틀린 키가 남으면 방마다 키 오류가 뜬다.
      if (!response?.ok) {
        setKeyMessage("키를 확인하지 못했어요. 저장하지 않았어요");
        return;
      }
      await browser.storage.local.set({ [GEMINI_KEY_KEY]: trimmed });
      await updateSettings({ hasGeminiKey: true });
      setKeyMessage("키가 확인됐어요");
    } catch {
      setKeyMessage("키를 저장하지 못했어요. 다시 시도해 주세요");
    } finally {
      setCheckingKey(false);
    }
  }

  async function clearStories() {
    if (!window.confirm("이 브라우저에 저장된 이야기를 모두 지울까요? 설정은 남아요.")) return;

    try {
      const everything = await browser.storage.local.get(null);
      const storyKeys = Object.keys(everything).filter((key) =>
        STORY_KEY_PREFIXES.some((prefix) => key.startsWith(prefix)),
      );
      await browser.storage.local.remove(storyKeys);
      setDataMessage("저장된 이야기를 모두 지웠어요");
    } catch {
      setDataMessage("이야기를 지우지 못했어요. 다시 시도해 주세요");
    }
  }

  return (
    <main className="options">
      <h1 className="options-title">지난 이야기 설정</h1>

      <ol className="options-intro">
        <li>zeta 대화방에 들어가면 이야기가 모여요</li>
        <li>확장 아이콘을 누르면 사이드패널이 열려요</li>
        <li>AI 리캡은 아래에서 켤 수 있어요(선택)</li>
      </ol>

      <p className="options-ai-state">AI 리캡: {isAiEnabled(settings) ? "켜짐" : "꺼짐"}</p>
      <p className="options-help">키가 있고 사용에 동의했을 때만 켜져요.</p>
      <p className="options-error" role="alert">
        {saveError}
      </p>

      <section className="options-field">
        <label className="options-label" htmlFor="gemini-key">
          Gemini API 키
        </label>
        <div className="options-row">
          <input
            id="gemini-key"
            className="options-input"
            type="password"
            autoComplete="off"
            value={apiKey}
            disabled={checkingKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
          <button
            type="button"
            className="options-button"
            disabled={checkingKey}
            onClick={() => void saveAndCheckKey()}
          >
            확인
          </button>
        </div>
        <p className="options-help" role="status">
          {keyMessage}
        </p>
        <p className="options-help">
          키가 유효한지만 확인해요. 결제·사용량 상태는 확인하지 않아요.
        </p>
        <p className="options-help">
          <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
            Google AI Studio
          </a>
          에서 무료로 발급받을 수 있어요. 확인된 키만 이 브라우저에 저장돼요.
        </p>
      </section>

      <section className="options-field">
        <label className="options-check">
          <input
            type="checkbox"
            checked={settings.aiConsent}
            onChange={(event) => void updateSettings({ aiConsent: event.target.checked })}
          />
          AI 리캡 사용에 동의해요
        </label>
        <p className="options-help">
          최근 메시지 최대 60개의 화자 이름과 본문을 Google Gemini로 보내 요약해요. 닉네임은
          "당신"으로 바꿔 보내고(한 글자 닉네임은 본문에서 가려내지 못해요) 방 정보는 보내지
          않아요. 무료 등급에서는 Google이 입력과 출력을 제품 개선에 쓸 수 있고
          사람이 검토할 수 있어요.
        </p>
      </section>

      <section className="options-field">
        <label className="options-label" htmlFor="recap-after-hours">
          리캡 기준 시간
        </label>
        <select
          id="recap-after-hours"
          className="options-input"
          value={settings.recapAfterHours}
          onChange={(event) =>
            void updateSettings({ recapAfterHours: Number(event.target.value) })
          }
        >
          {HOUR_CHOICES.map((hours) => (
            <option key={hours} value={hours}>
              {hours}시간
            </option>
          ))}
        </select>
        <p className="options-help">
          마지막 대화에서 이만큼 지난 방에 들어가면 지난 이야기 카드를 보여줘요.
        </p>
      </section>

      <section className="options-field">
        <h2 className="options-label">저장된 데이터</h2>
        <button type="button" className="options-button" onClick={() => void clearStories()}>
          이 브라우저에 저장된 이야기 모두 지우기
        </button>
        <p className="options-help" role="status">
          {dataMessage}
        </p>
      </section>
    </main>
  );
}
