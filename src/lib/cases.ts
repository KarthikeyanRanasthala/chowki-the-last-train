import { VOICES, type CaseId, type Language, type Voice } from "./voices";
export { LANGUAGES, type CaseId, type Language } from "./voices";

export const TOPICS = ["CARGO", "ORIGIN", "DATE", "PERMIT", "SEAL", "PERSONAL", "OTHER"] as const;
export type Topic = (typeof TOPICS)[number];
export type Expression = "calm" | "nervous" | "cracked";
export type Verdict = "CLEAR" | "HOLD";
export type DocumentId = "permit" | "slip" | "telegram" | "memo" | "case2";
type Field = "number" | "name" | "cargo" | "weight" | "origin" | "destination" | "date" | "seal" | "note";
export type EvidenceId = `${DocumentId}.${Field}`;
export type EvidencePair = readonly [EvidenceId, EvidenceId];
export type Bilingual = { native: string; english: string };
export type DocumentField = { id: EvidenceId; label: Bilingual; value: Bilingual };
export type CaseDocument = { id: DocumentId; language: Language; title: Bilingual; fields: readonly DocumentField[] };
export type Reply = { nativeReply: string; englishCaption: string; expression: Expression };
export type PressurePoint = { topic: Exclude<Topic, "OTHER">; trigger: string; strength: number };
export type Chip = { question: string; topic: Topic; kind: "sharp" | "bait" };
export type GameCase = Voice & {
  role: string;
  documents: readonly CaseDocument[];
  verdict: Verdict;
  contradictions: readonly EvidencePair[];
  debrief: string;
  pressurePoints: readonly [PressurePoint, PressurePoint, PressurePoint];
  chips: readonly [Chip, Chip, Chip];
  replies: Readonly<Record<Topic, Reply>>;
};

const englishLabels: Record<Field, string> = {
  number: "Consignment", name: "Courier", cargo: "Cargo", weight: "Weight", origin: "Origin",
  destination: "Destination", date: "Date", seal: "Seal", note: "Remarks",
};

const labels: Record<Language, Record<Field, string>> = {
  "hi-IN": {
    number: "खेप संख्या", name: "वाहक", cargo: "माल", weight: "वज़न", origin: "प्रस्थान", destination: "गंतव्य",
    date: "तारीख़", seal: "मुहर", note: "टिप्पणी",
  },
  "ta-IN": {
    number: "சரக்கு எண்", name: "சரக்கு எடுத்துச் செல்பவர்", cargo: "சரக்கு", weight: "எடை", origin: "புறப்பட்ட இடம்",
    destination: "சேருமிடம்", date: "தேதி", seal: "முத்திரை", note: "குறிப்பு",
  },
  "bn-IN": {
    number: "চালান নম্বর", name: "বাহক", cargo: "পণ্য", weight: "ওজন", origin: "প্রেরণস্থল",
    destination: "গন্তব্য", date: "তারিখ", seal: "সিলমোহর", note: "মন্তব্য",
  },
  "kn-IN": {
    number: "ಸರಕು ಸಂಖ್ಯೆ", name: "ಸಾಗಣೆದಾರರು", cargo: "ಸರಕು", weight: "ತೂಕ", origin: "ಹೊರಟ ಸ್ಥಳ",
    destination: "ತಲುಪುವ ಸ್ಥಳ", date: "ದಿನಾಂಕ", seal: "ಮುದ್ರೆ", note: "ಟಿಪ್ಪಣಿ",
  },
  "mr-IN": {
    number: "माल क्रमांक", name: "वाहक", cargo: "माल", weight: "वजन", origin: "पाठवण्याचे ठिकाण",
    destination: "गंतव्य", date: "दिनांक", seal: "शिक्का", note: "नोंद",
  },
};

function doc(language: Language, id: DocumentId, native: string, english: string, rows: [Field, string, string?][]): CaseDocument {
  return {
    language, id, title: { native, english },
    fields: rows.map(([key, value, translation]) => ({
      id: `${id}.${key}`,
      label: { native: labels[language][key], english: englishLabels[key] },
      value: { native: value, english: translation ?? value },
    })),
  };
}

function reply(nativeReply: string, englishCaption: string, expression: Expression = "calm"): Reply {
  return { nativeReply, englishCaption, expression };
}

const reusedNumber = "#NP-417";

export const CASES: readonly GameCase[] = [
  {
    ...VOICES[0], role: "Hardware supplier",
    documents: [
      doc("hi-IN", "permit", "माल ढुलाई परमिट", "Freight permit", [
        ["number", "#NP-402"], ["name", "रमेश तिवारी", "Ramesh Tiwari"],
        ["cargo", "पीतल का सामान", "Brass Hardware"], ["origin", "भोपाल", "Bhopal"],
        ["destination", "नंदीपुर", "Nandipur"], ["date", "३१ दिसंबर", "31 Dec"], ["seal", "सत्यापित", "Verified"],
      ]),
      doc("hi-IN", "slip", "रवानगी पर्ची", "Dispatch slip", [
        ["number", "#NP-402"], ["origin", "भोपाल", "Bhopal"], ["date", "३१ दिसंबर", "31 Dec"],
        ["cargo", "पीतल की कुंडियाँ", "Brass latches"],
        ["note", "गोदाम में गिनती पूरी। मुहर सही है।", "Count complete at the warehouse. Seal intact."],
      ]),
    ],
    verdict: "CLEAR", contradictions: [],
    debrief: "The slip confirms Bhopal and 31 Dec. Brass latches match the permit. The warehouse verified the seal.",
    pressurePoints: [
      { topic: "SEAL", trigger: "Who checked the seal?", strength: 12 },
      { topic: "CARGO", trigger: "Contents of the bundles", strength: 8 },
      { topic: "ORIGIN", trigger: "The Bhopal warehouse", strength: 6 },
    ],
    chips: [
      { question: "What brass hardware is inside the bundles?", topic: "CARGO", kind: "sharp" },
      { question: "Who checked the warehouse seal?", topic: "SEAL", kind: "sharp" },
      { question: "Has it been raining all day?", topic: "OTHER", kind: "bait" },
    ],
    replies: {
      CARGO: reply("दरवाज़ों की पीतल की कुंडियाँ हैं। कपड़े में बाँधी हैं, ताकि खरोंच न लगे।", "Brass door latches. I wrapped them in cloth so they wouldn't get scratched."),
      ORIGIN: reply("भोपाल के गोदाम से सीधे यहाँ आया हूँ। पर्ची पर भी भोपाल ही लिखा है।", "I came straight from the Bhopal warehouse. The slip says Bhopal too."),
      DATE: reply("आज ही माल निकला है, इकतीस दिसंबर को। दोनों कागज़ देख लीजिए।", "The goods went out today, 31 December. Check both papers."),
      PERMIT: reply("जी, मेरे नाम का परमिट है। नंबर एन पी चार सौ दो है।", "The permit is in my name. It's NP-402."),
      SEAL: reply("गोदाम के बाबू ने मेरे सामने गिनती की और मुहर जाँची थी।", "The warehouse clerk counted the goods and checked the seal in front of me."),
      PERSONAL: reply("नंदीपुर में भाई की दुकान है। सुबह उसे ये कुंडियाँ चाहिए।", "My brother has a shop in Nandipur. He needs these latches in the morning."),
      OTHER: reply("जी, माल के बारे में कुछ पूछना है?", "Is there anything you'd like to ask about the goods?"),
    },
  },
  {
    ...VOICES[1], role: "Textile equipment courier",
    documents: [
      doc("ta-IN", "permit", "சரக்குப் போக்குவரத்து அனுமதிச் சீட்டு", "Freight permit", [
        ["number", reusedNumber], ["name", "செந்தில் முருகன்", "Senthil Murugan"],
        ["cargo", "நெசவுத் தறிகள்", "Textile Looms"], ["origin", "மதுரை", "Madurai"],
        ["destination", "நந்திபூர்", "Nandipur"], ["date", "31 டிசம்பர்", "31 Dec"], ["seal", "சரிபார்க்கப்பட்டது", "Verified"],
      ]),
      doc("ta-IN", "slip", "சரக்கு அனுப்பிய ரசீது", "Dispatch slip", [
        ["number", reusedNumber], ["origin", "சேலம்", "Salem"], ["date", "29 டிசம்பர்", "29 Dec"],
        ["cargo", "நெசவுத் தறிகள்", "Textile Looms"],
        ["note", "இரவு நேரப் பதிவு. அசல் ரசீது.", "Night shift entry. Original slip."],
      ]),
    ],
    verdict: "HOLD", contradictions: [["permit.origin", "slip.origin"], ["permit.date", "slip.date"]],
    debrief: "The original dispatch entry is Salem, 29 Dec. The forged permit moves the same consignment to Madurai two days later.",
    pressurePoints: [
      { topic: "ORIGIN", trigger: "Salem versus Madurai", strength: 45 },
      { topic: "DATE", trigger: "Two missing days", strength: 42 },
      { topic: "PERMIT", trigger: "Who supplied NP-417?", strength: 22 },
    ],
    chips: [
      { question: "Why does the slip say Salem if the permit says Madurai?", topic: "ORIGIN", kind: "sharp" },
      { question: "Why did 29 Dec become 31 Dec on the permit?", topic: "DATE", kind: "sharp" },
      { question: "Do you enjoy travelling by train?", topic: "PERSONAL", kind: "bait" },
    ],
    replies: {
      CARGO: reply("நெசவுத் தறிகள்தான் சார். ரசீதிலும் அதேதான் போட்டிருக்கு.", "Textile looms, sir. The receipt says the same thing."),
      ORIGIN: reply("மதுரைன்னு சொல்லச் சொன்னாங்க, ஆனா சேலத்தில்தான் சரக்கை ஏத்தினோம்.", "I was told to say Madurai… but we loaded the goods in Salem.", "cracked"),
      DATE: reply("இருபத்தொன்பதாம் தேதிதான் அனுப்பினோம். முப்பத்தொண்ணுன்னு யார் எழுதினாங்கன்னு தெரியலையே.", "We dispatched on the 29th. I don't know who wrote the 31st.", "nervous"),
      PERMIT: reply("அலுவலகத்துல கொடுத்தாங்க சார். அந்த எண்ணை நான் எழுதல.", "The office gave it to me, sir. I didn't write that number.", "nervous"),
      SEAL: reply("சரக்கை வாங்கும்போதே முத்திரை இருந்தது. நான் அதைத் தொடல.", "The seal was there when I took delivery. I didn't touch it."),
      PERSONAL: reply("வேலைக்காக அடிக்கடி ரயில்ல போவேன். இன்னிக்கு மட்டும் சீக்கிரம் போகணும்.", "I take the train often for work. Today I need to hurry."),
      OTHER: reply("சார், சரக்கைப் பத்தி என்ன தெரிஞ்சுக்கணும்?", "Sir, what would you like to know about the freight?"),
    },
  },
  {
    ...VOICES[2], role: "Clock repairer",
    documents: [
      doc("bn-IN", "permit", "মাল পরিবহনের অনুমতিপত্র", "Freight permit", [
        ["number", "#NP-431"], ["name", "বিমল সেন", "Bimal Sen"],
        ["cargo", "পুরোনো পিতলের সামগ্রী", "Antique Brassware"], ["weight", "১৮ কেজি", "18 kg"],
        ["origin", "হাওড়া", "Howrah"], ["destination", "নন্দীপুর", "Nandipur"],
        ["date", "৩১ ডিসেম্বর", "31 Dec"], ["seal", "যাচাই করা হয়েছে", "Verified"],
      ]),
      doc("bn-IN", "telegram", "ওজন কেন্দ্রের তারবার্তা", "Weighbridge telegram", [
        ["number", "#NP-431"], ["cargo", "মন্দিরের ভারী ব্রোঞ্জের ঘণ্টা", "Heavy Temple Bronze Bell"],
        ["weight", "৬৪ কেজি", "64 kg"], ["note", "দুবার ওজন নেওয়া হয়েছে।", "Weighed twice."],
      ]),
    ],
    verdict: "HOLD", contradictions: [["permit.cargo", "telegram.cargo"], ["permit.weight", "telegram.weight"]],
    debrief: "Two weighings confirm a 64 kg temple bell. Neither the 18 kg brassware declaration nor the story about clock springs holds up.",
    pressurePoints: [
      { topic: "CARGO", trigger: "Bell and brassware versus clock springs", strength: 52 },
      { topic: "PERMIT", trigger: "The handwritten declaration", strength: 28 },
      { topic: "SEAL", trigger: "The crate was already closed", strength: 18 },
    ],
    chips: [
      { question: "How can clock springs weigh 64 kg when you declared 18 kg?", topic: "CARGO", kind: "sharp" },
      { question: "Who filled in the declaration on NP-431?", topic: "PERMIT", kind: "sharp" },
      { question: "How long have you repaired clocks?", topic: "PERSONAL", kind: "bait" },
    ],
    replies: {
      CARGO: reply("ঘড়ির স্প্রিং ছাড়া কিছু নেই! চৌষট্টি কিলো কী করে হবে? আবার ওজন করুন।", "It's only clock springs! How could that weigh 64 kilos? Weigh it again.", "cracked"),
      ORIGIN: reply("হাওড়া থেকেই বাক্সটা তুলেছি। সোজা নন্দীপুরে যাচ্ছি।", "I picked up the crate in Howrah. I'm going straight to Nandipur."),
      DATE: reply("আজ একত্রিশে ডিসেম্বর। আজই বাক্সটা হাতে পেয়েছি।", "It's the 31st of December. I received the crate today."),
      PERMIT: reply("ওই হাতের লেখা আমার নয়। ফর্মটা ভরাই ছিল, আমি শুধু সই করেছি।", "That isn't my handwriting. The form was already filled in. I only signed it.", "nervous"),
      SEAL: reply("আমার হাতে আসার আগেই বাক্সে সিল মারা ছিল। আমি খুলিনি।", "The crate was sealed before I got it. I never opened it.", "nervous"),
      PERSONAL: reply("ছোটবেলা থেকে বাবার দোকানে ঘড়ি সারানো শিখেছি।", "I learned to repair clocks at my father's shop as a boy."),
      OTHER: reply("বাক্সটা নিয়ে কী জানতে চান বলুন।", "Tell me what you want to know about the crate."),
    },
  },
  {
    ...VOICES[3], role: "Coffee cooperative representative",
    documents: [
      doc("kn-IN", "permit", "ಸರಕು ಸಾಗಣೆ ಪರವಾನಗಿ", "Freight permit", [
        ["number", "#NP-449"], ["name", "ಕಾವ್ಯಾ ರಾವ್", "Kavya Rao"],
        ["cargo", "ಕಾಫಿ ಮಾದರಿಗಳು", "Coffee Samples"], ["origin", "ಮೈಸೂರು", "Mysuru"],
        ["destination", "ನಂದಿಪುರ", "Nandipur"], ["date", "೩೧ ಡಿಸೆಂಬರ್", "31 Dec"],
        ["seal", "ಬದಲಿ ಕೆಂಪು ಮುದ್ರೆ #SR-88", "Replacement Red Seal #SR-88"],
      ]),
      doc("kn-IN", "telegram", "ಸ್ಟೇಷನ್ ಮಾಸ್ಟರ್ ಅವರ ತಂತಿ ಸಂದೇಶ", "Station Master telegram", [
        ["number", "#NP-449"], ["seal", "ಬದಲಿ ಕೆಂಪು ಮುದ್ರೆ #SR-88 ಅಧಿಕೃತವಾಗಿದೆ", "Replacement Red Seal #SR-88 authorized"],
        ["note", "ಮಳೆಯಲ್ಲಿ ಹಳೆಯ ಮುದ್ರೆ ಹಾಳಾಗಿದೆ. ಸರಕು ಸಾಗಣೆಗೆ ಅನುಮತಿ ನೀಡಲಾಗಿದೆ.", "Rain damaged the old seal. Freight approved for onward transit."],
      ]),
    ],
    verdict: "CLEAR", contradictions: [],
    debrief: "The Station Master explicitly authorized replacement seal #SR-88. Kavya is eloping tonight. Her fear of missing the train has nothing to do with the coffee.",
    pressurePoints: [
      { topic: "PERSONAL", trigger: "Her partner waiting on the platform", strength: 85 },
      { topic: "DATE", trigger: "The late departure", strength: 45 },
      { topic: "SEAL", trigger: "Rain and the replacement seal", strength: 18 },
    ],
    chips: [
      { question: "Who authorized red seal SR-88?", topic: "SEAL", kind: "sharp" },
      { question: "Why are you so nervous about the delay? Who is waiting?", topic: "PERSONAL", kind: "sharp" },
      { question: "What does the coffee taste like?", topic: "CARGO", kind: "bait" },
    ],
    replies: {
      CARGO: reply("ಸಹಕಾರ ಸಂಘದ ಕಾಫಿ ಮಾದರಿಗಳು. ಒಂದೊಂದು ತೋಟದ ಕಾಳುಗಳನ್ನು ಬೇರೆ ಚೀಲಗಳಲ್ಲಿ ಇಟ್ಟಿದ್ದೇವೆ.", "Coffee samples from the cooperative. The beans from each estate are in separate bags."),
      ORIGIN: reply("ಮೈಸೂರಿನಿಂದ ಹೊರಟೆ. ನಂದಿಪುರದಲ್ಲಿ ಮಾದರಿಗಳನ್ನು ಕೊಡಬೇಕು.", "I left Mysuru. I have to deliver the samples in Nandipur."),
      DATE: reply("ಇವತ್ತೇ ಹೊರಡಬೇಕು. ಈ ರೈಲು ತಪ್ಪಿದರೆ ನಮ್ಮ ಯೋಜನೆ ಎಲ್ಲ ಹಾಳಾಗುತ್ತೆ.", "I have to leave tonight. If I miss this train, all our plans will fall apart.", "nervous"),
      PERMIT: reply("ಪರವಾನಗಿ ನನ್ನ ಹೆಸರಿನಲ್ಲಿದೆ. ತಂತಿ ಸಂದೇಶದಲ್ಲೂ ಅದೇ ಸರಕು ಸಂಖ್ಯೆ ಇದೆ.", "The permit is in my name. The telegram has the same consignment number."),
      SEAL: reply("ಮಳೆಗೆ ಹಳೆಯ ಮುದ್ರೆ ಹಾಳಾಯಿತು. ಸ್ಟೇಷನ್ ಮಾಸ್ಟರ್ ಅವರೇ ಹೊಸ ಕೆಂಪು ಮುದ್ರೆಗೆ ಅನುಮತಿ ಕೊಟ್ಟರು.", "Rain ruined the old seal. The Station Master personally authorized the new red one."),
      PERSONAL: reply("ಅವರು ಪ್ಲಾಟ್‌ಫಾರ್ಮ್‌ನಲ್ಲಿ ಕಾಯುತ್ತಿದ್ದಾರೆ. ಮನೆಯಲ್ಲಿ ಯಾರಿಗೂ ಹೇಳದೆ ನಾವಿಬ್ಬರೂ ಮದುವೆಯಾಗಲು ಹೊರಟಿದ್ದೇವೆ. ದಯವಿಟ್ಟು ಯಾರಿಗೂ ಹೇಳಬೇಡಿ.", "My partner is waiting on the platform. We're eloping. Please don't tell anyone.", "cracked"),
      OTHER: reply("ಕ್ಷಮಿಸಿ, ಸ್ವಲ್ಪ ಬೇಗ ಮಾಡುತ್ತೀರಾ?", "I'm sorry, could you hurry a little?", "nervous"),
    },
  },
  {
    ...VOICES[4], role: "Senior dispatcher",
    documents: [
      doc("mr-IN", "permit", "मालवाहतूक परवाना", "Freight permit", [
        ["number", reusedNumber], ["name", "निलेश देशमुख", "Nilesh Deshmukh"],
        ["cargo", "रेल्वे सिग्नलचे रिले", "Railway Signal Relays"], ["weight", "६४ किलो", "64 kg"],
        ["origin", "नागपूर", "Nagpur"], ["destination", "नंदीपूर", "Nandipur"],
        ["date", "३१ डिसेंबर", "31 Dec"], ["seal", "पडताळलेला", "Verified"],
      ]),
      doc("mr-IN", "memo", "वाहकाची हस्तलिखित चिठ्ठी", "Handwritten courier memo", [
        ["name", "निलेश देशमुख", "Nilesh Deshmukh"],
        ["cargo", "मंदिराची कांस्य घंटा, ६४ किलो — #NP-431", "Bronze temple bell, 64 kg — #NP-431"],
        ["note", "बिमलकडची पेटी रिलेंच्या नावाने शेवटच्या गाडीत चढवा. — निलेश", "Load Bimal's crate on the last train as relays. — Nilesh"],
      ]),
      doc("ta-IN", "case2", "முந்தைய சரக்குப் பதிவு", "Desk register · Case 2", [
        ["number", reusedNumber], ["name", "செந்தில் முருகன்", "Senthil Murugan"],
        ["cargo", "நெசவுத் தறிகள்", "Textile Looms"],
      ]),
    ],
    verdict: "HOLD", contradictions: [["permit.number", "case2.number"], ["permit.weight", "memo.cargo"]],
    debrief: "The senior dispatcher reused Senthil's NP-417. His memo orders Bimal's 64 kg temple bell relabelled as signal relays for the Last Express.",
    pressurePoints: [
      { topic: "PERMIT", trigger: "The reused NP-417", strength: 52 },
      { topic: "CARGO", trigger: "Bimal's 64 kg bell in the memo", strength: 55 },
      { topic: "PERSONAL", trigger: "Who signed the handwritten order?", strength: 28 },
    ],
    chips: [
      { question: "Why is Senthil's NP-417 on your permit too?", topic: "PERMIT", kind: "sharp" },
      { question: "Why does your memo call the 64 kg relays a temple bell?", topic: "CARGO", kind: "sharp" },
      { question: "Where did you start your journey?", topic: "ORIGIN", kind: "bait" },
    ],
    replies: {
      CARGO: reply("ते रिले आहेत, बिमलच्या पेटीचं वजनही चौसष्ट किलो होतं. ती चिठ्ठी तुम्हाला कुठे मिळाली?", "They're relays… Bimal's crate also weighed 64 kilos. Where did you get that note?", "cracked"),
      ORIGIN: reply("नागपूरहून आलो. नंदीपूरला हे सामान पोहोचवायचं आहे.", "I came from Nagpur. This equipment has to reach Nandipur."),
      DATE: reply("आज एकतीस डिसेंबर. मध्यरात्रीच्या आत माल चढला पाहिजे.", "Today is 31 December. We have to load the goods before midnight."),
      PERMIT: reply("चारशे सतरा, सेंथिलचा क्रमांक पुन्हा वापरला, हो. वेळ नव्हता म्हणून.", "Four seventeen… yes, I reused Senthil's number. There was no time.", "cracked"),
      SEAL: reply("शिक्का तपासलेला आहे. परवान्यावर तशी नोंद आहे.", "The seal was checked. It's recorded on the permit."),
      PERSONAL: reply("हो, चिठ्ठीवरची सही माझीच आहे. माल चढवायची जबाबदारी माझी आहे.", "Yes, the signature on the note is mine. Loading the freight is my responsibility.", "nervous"),
      OTHER: reply("गाडी सुटतेय. मालाबद्दल काही विचारायचं असेल तर विचारा.", "The train is leaving. Ask me what you need to know about the freight."),
    },
  },
];

export function getCase(id: CaseId): GameCase {
  return CASES[id - 1];
}

export function isContradiction(courier: GameCase, pins: readonly EvidenceId[]) {
  return pins.length === 2 && courier.contradictions.some(([a, b]) => pins.includes(a) && pins.includes(b));
}
