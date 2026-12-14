import { GoogleGenerativeAI } from '@google/generative-ai';
import { NextResponse } from 'next/server';

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

export async function POST(req: Request) {
  try {
    const { topic, subtopics, depth, difficulty, gridSize } = await req.json();
    const targetQuestions = (gridSize * gridSize) + 10; // Cadangan +10 soal untuk shuffle & review

    const model = genAI.getGenerativeModel({ model: 'gemini-3.5-flash-lite' });

    const prompt = `Anda adalah guru Fisika SMA profesional dan ahli kurikulum. Buat tepat ${targetQuestions} soal pilihan ganda berkualitas tinggi tentang materi Fisika SMA berikut:
Topik Utama: ${topic}
Subtopik / Materi: ${subtopics}
Level Kognitif: ${depth}
Tingkat Kesulitan: ${difficulty}

KETENTUAN TEKS/MATEMATIKA:
1. DILARANG KERAS menggunakan format LaTeX (seperti $, $$, \\frac, \\times). Gunakan teks biasa (unicode).
2. WAJIB menggunakan angka yang "cantik" dan mudah dihitung (bilangan bulat atau desimal sederhana). Hindari desimal acak yang panjang.
3. Gunakan simbol teks biasa seperti "x" untuk kali, "/" untuk bagi.

KETENTUAN DIAGRAM/VISUALISASI:
- Jika soal membutuhkan diagram sederhana (Rangkaian Listrik, Vektor Gaya, Grafik), sertakan string SVG rapi di properti "svgDiagram".
- Jika soal TIDAK membutuhkan diagram, isi "svgDiagram" dengan null.

Wajib kembalikan HANYA teks JSON murni (array dari objek) tanpa format markdown.
Struktur tiap objek:
[
  {
    "question": "teks pertanyaan lengkap tanpa LaTeX",
    "svgDiagram": "<svg viewBox='0 0 350 160' ...>...</svg>" atau null,
    "options": { "A": "opsi A", "B": "opsi B", "C": "opsi C", "D": "opsi D" },
    "correct": "A/B/C/D",
    "explanation": "pembahasan singkat, padat, dan langsung ke konsep fisika",
    "concept": "subkonsep fisika"
  }
]`;

    const result = await model.generateContent(prompt);
    const responseText = result.response.text();
    const cleanedJson = responseText.replace(/```json/g, '').replace(/```/g, '').trim();
    const questions = JSON.parse(cleanedJson);

    return NextResponse.json({ questions });
  } catch (error: any) {
    console.error('Error generating questions:', error);
    return NextResponse.json(
      { error: error.message || 'Terjadi kesalahan saat menghubungi AI Gemini' },
      { status: 500 }
    );
  }
}
