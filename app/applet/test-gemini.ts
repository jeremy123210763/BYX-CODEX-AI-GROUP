import dotenv from 'dotenv';
dotenv.config();

import { GoogleGenAI } from '@google/genai';
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
async function run() {
    try {
        const result = await ai.models.generateContent({
            model: 'gemini-2.5-pro',
            contents: 'say hello'
        });
        console.log(result.text);
    } catch(e) { console.error('Error:', e); }
}
run();
