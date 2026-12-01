import { describe, expect, it } from "vitest";
import { createSseParser } from "../src/core/sse";
import { readFixture } from "./fixtures";

const encoder = new TextEncoder();
const streamBytes = encoder.encode(readFixture("stream-complete.txt"));

// 바이트 배열을 주어진 위치들에서 잘라 순서대로 넣고, 나온 이벤트를 모두 모은다.
function parseInPieces(bytes: Uint8Array, cutPositions: number[]): unknown[] {
  const parser = createSseParser();
  const events: unknown[] = [];
  let start = 0;
  for (const end of [...cutPositions, bytes.length]) {
    events.push(...parser.push(bytes.slice(start, end)));
    start = end;
  }
  return events;
}

function everyNBytes(total: number, size: number): number[] {
  const positions: number[] = [];
  for (let position = size; position < total; position += size) positions.push(position);
  return positions;
}

describe("createSseParser", () => {
  const whole = parseInPieces(streamBytes, []);

  it("픽스처를 이벤트 3개로 자르고 마지막이 CHAT_COMPLETE다", () => {
    expect(whole).toHaveLength(3);
    expect(whole.map((event) => (event as { event: string }).event)).toEqual([
      "IN_PROGRESS",
      "IN_PROGRESS",
      "CHAT_COMPLETE",
    ]);
    expect(whole[2]).toMatchObject({ replyMessage: { id: "MESSAGE-897-d" } });
  });

  it("1바이트씩 넣어도 결과가 같다(한글 한 글자가 청크 사이에서 갈라진다)", () => {
    expect(parseInPieces(streamBytes, everyNBytes(streamBytes.length, 1))).toEqual(whole);
  });

  it("7바이트씩 넣어도 결과가 같다", () => {
    expect(parseInPieces(streamBytes, everyNBytes(streamBytes.length, 7))).toEqual(whole);
  });

  it("이벤트 중간과 구분자(\\n\\n) 사이에서 끊겨도 결과가 같다", () => {
    const text = readFixture("stream-complete.txt");
    const firstSeparator = encoder.encode(text.slice(0, text.indexOf("\n\n"))).length;
    expect(parseInPieces(streamBytes, [10, firstSeparator + 1, streamBytes.length - 40])).toEqual(whole);
  });

  it("이벤트가 끝나기 전에는 내보내지 않고, 구분자가 오면 스트림 종료 없이 바로 내보낸다", () => {
    const parser = createSseParser();
    expect(parser.push(encoder.encode('data:{"event":"CHAT_COMPLETE"}'))).toEqual([]);
    expect(parser.push(encoder.encode("\n"))).toEqual([]);
    expect(parser.push(encoder.encode("\n"))).toEqual([{ event: "CHAT_COMPLETE" }]);
  });

  it("data: 뒤의 공백 한 칸을 허용한다", () => {
    const parser = createSseParser();
    expect(parser.push(encoder.encode('data: {"event":"IN_PROGRESS"}\n\n'))).toEqual([
      { event: "IN_PROGRESS" },
    ]);
  });

  it("data가 없거나 JSON이 아닌 이벤트는 건너뛰고 다음 이벤트를 계속 읽는다", () => {
    const parser = createSseParser();
    const input = ': keep-alive\n\nevent: ping\n\ndata:[DONE\n\ndata:{"event":"IN_PROGRESS"}\n\n';
    expect(parser.push(encoder.encode(input))).toEqual([{ event: "IN_PROGRESS" }]);
  });
});
