import { z } from "zod";

// 쓰는 필드만 검사하고 나머지는 버린다(z.object 기본 동작)

// 글 조각, 저장해서 쓰는 종류이므로 필드가 하나라도 어긋나면 실패
const textContentSchema = z.object({
  type: z.literal("TEXT"),
  speakerName: z.string().nullable(),
  position: z.string(),
  text: z.string(),
});

export type TextContent = z.infer<typeof textContentSchema>;

// 이미지처럼 저장하지 않는 종류는 type만 확인하고 넘어간다. 
const otherContentSchema = z.object({
  type: z.string().refine((type) => type !== "TEXT"),
});

const contentSchema = z.union([textContentSchema, otherContentSchema]);

export const messageSchema = z.object({
  id: z.string(),
  sender: z.object({ type: z.enum(["USER", "BOT"]) }),
  contents: z.array(contentSchema),
  candidateId: z.string().nullable(),
  // 정렬 기준으로 날짜로 읽히지 않는 값은 여기서 막는다.
  messageTime: z.string().refine((value) => !Number.isNaN(Date.parse(value))),
  isIntro: z.boolean(),
});

export type ZetaMessage = z.infer<typeof messageSchema>;

// GET /rooms/{roomId}
export const roomSchema = z.object({
  id: z.string(),
  plot: z.object({
    name: z.string(),
    characters: z.array(z.object({ name: z.string(), imageUrl: z.string().nullable() })),
  }),
});

// 유저·캐릭터가 아닌 메시지(플롯 도입부의 이미지를 SYSTEM이 보낸다). 저장하지 않으므로 보낸 쪽만 확인
const otherSenderMessageSchema = z.object({
  sender: z.object({ type: z.string().refine((type) => type !== "USER" && type !== "BOT") }),
});

// GET /rooms/{roomId}/messages
export const messagesPageSchema = z.object({
  messages: z.array(z.union([messageSchema, otherSenderMessageSchema])),
});

type ListedMessage = z.infer<typeof messagesPageSchema>["messages"][number];

// 목록에 섞인 메시지 가운데 유저,캐릭터 메시지만 가려낸다.
export function isChatMessage(message: ListedMessage): message is ZetaMessage {
  return "id" in message;
}

// POST /rooms/{roomId}/messages/stream 의 CHAT_COMPLETE 이벤트
export const chatCompleteSchema = z.object({
  event: z.literal("CHAT_COMPLETE"),
  requestMessage: messageSchema,
  replyMessage: messageSchema,
});

// PUT /rooms/{roomId}/messages/{messageId}
export const messageUpdatedSchema = z.object({
  message: messageSchema,
});

// payload는 종류별 스키마로 따로 검증
export const observedEventSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.enum(["room.seen", "messages.page", "message.completed", "message.updated"]),
    roomId: z.string(),
    requestedAt: z.string(),
    payload: z.unknown(),
  }),
  z.object({ type: z.literal("observe.error"), roomId: z.string(), reason: z.string() }),
]);
