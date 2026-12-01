import { useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  GEMINI_KEY_KEY,
  isAiEnabled,
  SETTINGS_KEY,
  STATUS_KEY,
  type KeyCheckRequest,
  type KeyCheckResponse,
  type Settings,
} from "@/core/types";

const HOUR_CHOICES = [1, 3, 6, 12, 24];
// 방마다 만들어지는 저장 키의 앞머리. "모두 지우기"가 이 키들을 지운다.
const STORY_KEY_PREFIXES = ["room:", "recap:", "dismissed:"];

export function App() {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [apiKey, setApiKey] = useState("");
  const [keyMessage, setKeyMessage] = useState("");
  const [dataMessage, setDataMessage] = useState("");

  useEffect(() => {
    void browser.storage.local.get([SETTINGS_KEY, GEMINI_KEY_KEY]).then((stored) => {
      setSettings({ ...DEFAULT_SETTINGS, ...(stored[SETTINGS_KEY] as Partial<Settings>) });
      setApiKey((stored[GEMINI_KEY_KEY] as string | undefined) ?? "");
    });
  }, []);

  if (settings === null) return null;

  // 설정은 해당 화면에서만 사용하고, 바꾸는 즉시 저장
  function saveSettings(next: Settings) {
    setSettings(next);
    void browser.storage.local.set({ [SETTINGS_KEY]: next });
  }

  async function saveAndCheckKey(current: Settings) {
    const trimmed = apiKey.trim();
    setApiKey(trimmed);

    if (trimmed === "") {
      await browser.storage.local.remove(GEMINI_KEY_KEY);
      saveSettings({ ...current, hasGeminiKey: false });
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
    saveSettings({ ...current, hasGeminiKey: true });
    setKeyMessage("키가 확인됐어요");
  }

  async function clearStories() {
    if (!window.confirm("이 브라우저에 저장된 이야기를 모두 지울까요? 설정은 남아요.")) return;

    const everything = await browser.storage.local.get(null);
    const storyKeys = Object.keys(everything).filter(
      (key) => key === STATUS_KEY || STORY_KEY_PREFIXES.some((prefix) => key.startsWith(prefix)),
    );
    await browser.storage.local.remove(storyKeys);
    setDataMessage("저장된 이야기를 모두 지웠어요");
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
            onChange={(event) => setApiKey(event.target.value)}
          />
          <button
            type="button"
            className="options-button"
            onClick={() => void saveAndCheckKey(settings)}
          >
            확인
          </button>
        </div>
        <p className="options-help" role="status">
          {keyMessage}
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
            onChange={(event) => saveSettings({ ...settings, aiConsent: event.target.checked })}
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
            saveSettings({ ...settings, recapAfterHours: Number(event.target.value) })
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
