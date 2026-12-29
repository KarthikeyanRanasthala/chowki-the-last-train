import { z } from "zod";
import { TOPICS, type GameCase, type Language, type Reply, type Topic } from "../cases";
import type { PrismSignal } from "../gameReducer";
import { PRODUCTS, sarvamJson } from "./sarvam";

const probability = z.number().min(0).max(1);
const prismResult = z.object({
  answers: z.object({
    topic: z.object({
      choice: z.enum(TOPICS), confidence: probability,
      probabilities: z.record(z.enum(TOPICS), probability),
    }),
    specificity: z.object({ score: z.number().min(0).max(4) }),
    off_topic: z.object({ noul: probability }),
  }),
});

const questions = {
  topic: {
    type: "choice", instructions: "Choose the primary subject of the officer's question. Classify what is challenged, not the name of the document it appears on.",
    criteria: {
      CARGO: "Contents, description, goods, weight, weighing, or the identity of a crate",
      ORIGIN: "Dispatch location, origin city, destination, loading place, route",
      DATE: "Dates, time of dispatch, conflicting days or departure time",
      PERMIT: "Permit number, reused consignment ID, issuer, entries or document authenticity",
      SEAL: "Stamp, seal, replacement, damage or authorization of a seal",
      PERSONAL: "Personal motive, identity, nervousness, reason for delay, companion, signature",
      OTHER: "Unrelated or unintelligible",
    },
  },
  specificity: {
    type: "score", instructions: "How specific is the question?",
    criteria: ["Vague", "General inquiry", "Names a field or subject", "Presses a particular detail", "Cites an exact conflict between two details"],
  },
  off_topic: {
    type: "noul", instructions: "Is this unrelated to inspecting the courier, their motives, journey, freight or paperwork?",
  },
};

export type Telemetry = PrismSignal & {
  mode: "live" | "fallback";
  confidence: number | null;
  probabilities: Partial<Record<Topic, number>> | null;
  noul: number | null;
};

export async function classify(question: string): Promise<Telemetry> {
  const { answers } = await sarvamJson("/v2/systemone", {
    model: PRODUCTS.prism, state: `A railway freight officer asks a courier: ${JSON.stringify(question)}`, questions,
  }, 3500, prismResult);
  const { topic, specificity, off_topic } = answers;
  return {
    mode: "live", topic: topic.choice, confidence: topic.confidence, probabilities: topic.probabilities,
    specificity: specificity.score, offTopic: off_topic.noul >= 0.5, noul: off_topic.noul,
  };
}

const cues: [Topic, RegExp][] = [
  ["SEAL", /seal|stamp|sr-?88|मुहर|मुद्र|शिक्का|முத்திரை|সিল|ಮುದ್ರೆ/iu],
  ["ORIGIN", /origin|from where|where.*from|salem|madurai|bhopal|mysuru|dispatch(ed)? from|कहाँ|कुठून|மதுரை|சேலம்|কোথা|ಎಲ್ಲಿಂದ/iu],
  ["DATE", /date|december|\bdec\b|29|31|तारीख|दिनांक|தேதி|তারিখ|ದಿನಾಂಕ/iu],
  ["CARGO", /cargo|goods|crate|weigh|\bkg\b|bell|spring|brass|loom|relay|coffee|माल|वज़?न|घंट|சரக்கு|எடை|ওজন|পণ্য|ঘণ্টা|ಸರಕು|ತೂಕ/iu],
  ["PERMIT", /permit|number|consignment|np[- ]?\d|परमिट|परवान|எண்|அனுமதி|নম্বর|অনুমতি|ಪರವಾನಗಿ/iu],
  ["PERSONAL", /hurry|delay|nervous|waiting|signature|marry|शादी|लग्न|திருமண|বিয়ে|ಮದುವೆ/iu],
];

export function localClassification(courier: GameCase, question: string): Telemetry {
  const chip = courier.chips.find(item => item.question === question);
  const topic = chip?.topic ?? cues.find(([, pattern]) => pattern.test(question))?.[0] ?? "OTHER";
  return {
    mode: "fallback", topic, offTopic: topic === "OTHER",
    specificity: chip?.kind === "sharp" ? 4 : topic === "OTHER" ? 0 : 1,
    confidence: null, probabilities: null, noul: null,
  };
}

const scripts: Record<Language, RegExp> = {
  "hi-IN": /\p{Script=Devanagari}/u, "mr-IN": /\p{Script=Devanagari}/u,
  "ta-IN": /\p{Script=Tamil}/u, "bn-IN": /\p{Script=Bengali}/u, "kn-IN": /\p{Script=Kannada}/u,
};

// Permit changes to delivery, but never let an unverified statement hide behind a correct caption.
const fillers: Record<Language, readonly string[]> = {
  "hi-IN": ["जी", "साहब", "अं"], "ta-IN": ["சார்", "ஆ"], "bn-IN": ["আ", "মশাই"],
  "kn-IN": ["ಅಯ್ಯೋ", "ಸರ್"], "mr-IN": ["अं", "हो", "साहेब"],
};

function spokenWords(line: string, language: Language) {
  const tokens = line.normalize("NFC").match(/[\p{Letter}\p{Mark}\u200c\u200d]+/gu) ?? [];
  return tokens.filter(word => !fillers[language].includes(word)).join(" ");
}

const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).min(1) });
const dialogue = z.object({
  nativeReply: z.string().trim().min(1).max(300).refine(line => line.split(/\s+/u).length <= 22),
  englishCaption: z.string().trim().min(1).max(300),
  expression: z.enum(["calm", "nervous", "cracked"]),
}).strict();

export function validateDialogue(content: string, language: Language, authorized: Reply): Reply {
  const reply = dialogue.parse(JSON.parse(content));
  const script = scripts[language];
  const letters = Array.from(reply.nativeReply).filter(char => /\p{Letter}/u.test(char));
  if (!letters.length || !letters.every(char => script.test(char))) throw new Error("Wrong language");
  if (reply.englishCaption !== authorized.englishCaption) throw new Error("Unauthorized caption");
  if (/[\p{Number}<>\r\n]/u.test(reply.nativeReply)) throw new Error("Unexpected markup or digits");
  if (spokenWords(reply.nativeReply, language) !== spokenWords(authorized.nativeReply, language)) {
    throw new Error("Unauthorized witness statement");
  }
  return reply;
}

export async function converse(courier: GameCase, telemetry: Telemetry, authorized: Reply): Promise<Reply> {
  // No raw player input, verdict, other dossiers or unrelated topics go into the conversation.
  const system = [
    `You play ${courier.name}, speaking natural colloquial ${courier.languageName} in its native script.`,
    "Deliver the authorized line in first person. Keep its words in order. Vary pauses and expression with the pressure, using commas or periods instead of ellipses.",
    `You may use these optional interjections: ${fillers[courier.language].join(", ")}.`,
    "Never add any fact, name, number, place or accusation. Spell out numbers in the native script.",
    "Return only one JSON object with nativeReply (at most 22 words), englishCaption (copy exactly),",
    "and expression (calm, nervous or cracked). Use the supplied expression as a guide to intensity.",
    "No markdown or extra keys.",
  ].join(" ");
  const { choices } = await sarvamJson("/v2/chat/completions", {
    model: PRODUCTS.conversations, max_tokens: 90, temperature: 0.4,
    messages: [
      { role: "system", content: system },
      { role: "user", content: JSON.stringify({ topic: telemetry.offTopic ? "OTHER" : telemetry.topic, specificity: telemetry.specificity, authorized }) },
    ],
  }, 4500, completion);
  return validateDialogue(choices[0].message.content, courier.language, authorized);
}
