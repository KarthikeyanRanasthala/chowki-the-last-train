export const LANGUAGES = ["hi-IN", "ta-IN", "bn-IN", "kn-IN", "mr-IN"] as const;
export type Language = (typeof LANGUAGES)[number];
export type CaseId = 1 | 2 | 3 | 4 | 5;

function clip(id: CaseId, native: string, english: string) {
  return { native, english, audio: `/audio/case-${id}-opening.wav` };
}

export const VOICES = [
  {
    id: 1, name: "Ramesh Tiwari", language: "hi-IN", languageName: "Hindi", speaker: "anand_hi_documentary",
    opening: clip(1, "नमस्ते साहब। भोपाल से पीतल की कुंडियाँ लाया हूँ। ये रहा मेरा परमिट।", "Good evening, officer. I've brought brass latches from Bhopal. Here's my permit."),
  },
  {
    id: 2, name: "Senthil Murugan", language: "ta-IN", languageName: "Tamil", speaker: "aravind_ta_suspense",
    opening: clip(2, "வணக்கம் சார். மதுரையிலிருந்து தறிகள் வந்திருக்கு. இந்த ரயிலை விட்டா நாளைக்குத்தான் போக முடியும்.", "Good evening, sir. The looms are from Madurai. If I miss this train, I'll have to wait until tomorrow."),
  },
  {
    id: 3, name: "Bimal Sen", language: "bn-IN", languageName: "Bengali", speaker: "bimal_bn_suspense",
    opening: clip(3, "নমস্কার। বাক্সে শুধু ঘড়ির স্প্রিং আছে। একেবারে হালকা, নিজেই বয়ে এনেছি।", "Good evening. Just clock springs in the crate. Very light. I carried it myself."),
  },
  {
    id: 4, name: "Kavya Rao", language: "kn-IN", languageName: "Kannada", speaker: "chaitra_kn_conversation",
    opening: clip(4, "ನಮಸ್ಕಾರ. ಮೈಸೂರಿನಿಂದ ಕಾಫಿ ಮಾದರಿಗಳನ್ನು ತಂದಿದ್ದೇನೆ. ದಯವಿಟ್ಟು ಬೇಗ ನೋಡುತ್ತೀರಾ? ರೈಲಿಗೆ ತಡವಾಗುತ್ತಿದೆ.", "Hello. I've brought coffee samples from Mysuru. Could you check quickly, please? I'm running late for the train."),
  },
  {
    id: 5, name: "Nilesh Deshmukh", language: "mr-IN", languageName: "Marathi", speaker: "soham_mr_narration",
    opening: clip(5, "मी निलेश देशमुख, वरिष्ठ प्रेषण अधिकारी. सिग्नलचे रिले आहेत. गाडी सुटायच्या आत शिक्का मारा.", "Nilesh Deshmukh, senior dispatcher. Signal relays. Stamp this before the train leaves."),
  },
] as const;
export type Voice = (typeof VOICES)[number];
