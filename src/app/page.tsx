'use client';

import React, { useState } from 'react';

// Tipe Data Soal
interface Question {
  id?: string;
  question: string;
  svgDiagram?: string | null;
  options: { [key: string]: string };
  correct: string;
  explanation: string;
  concept: string;
}

// Tipe Data Sel Papan (Tanpa nempel soal)
interface BoardCell {
  id: number;
  row: number;
  col: number;
  owner: string | null;
}

// Tipe Data Regu
interface Team {
  id: string;
  name: string;
  symbol: string; 
  color: string;
  badgeBg: string;
  badgeText: string;
  borderColor: string;
}

export default function PhysicsBattleApp() {
  // Config State
  const [topic, setTopic] = useState('Listrik Statis');
  const [subtopics, setSubtopics] = useState('Kapasitor, Hukum Coulomb, dan Medan Listrik');
  const [depth, setDepth] = useState('C3 - Aplikasi');
  const [difficulty, setDifficulty] = useState('Sedang');
  const [gridSize, setGridSize] = useState<number>(5);

  // Teams Config State
  const [teamCount, setTeamCount] = useState<number>(2);
  const [teamNames, setTeamNames] = useState<{ [key: string]: string }>({
    A: 'Regu A',
    B: 'Regu B',
    C: 'Regu C',
    D: 'Regu D',
  });

  // Flow State: 'HOME' | 'SETUP' | 'REVIEW' | 'PLAYING' | 'GAMEOVER'
  const [gameState, setGameState] = useState<'HOME' | 'SETUP' | 'REVIEW' | 'PLAYING' | 'GAMEOVER'>('HOME');
  const [winner, setWinner] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  // Pool Soal & Papan
  const [rawQuestions, setRawQuestions] = useState<Question[]>([]); // Soal hasil generate AI
  const [availableQuestions, setAvailableQuestions] = useState<Question[]>([]); // Tumpukan soal aktif di game
  const [board, setBoard] = useState<BoardCell[]>([]);
  
  // Game Turn & Scores State
  const [currentTeamIndex, setCurrentTeamIndex] = useState<number>(0);
  const [scores, setScores] = useState<{ [key: string]: number }>({ A: 0, B: 0, C: 0, D: 0 });

  // Active Question Modal
  const [activeCell, setActiveCell] = useState<BoardCell | null>(null);
  const [currentQuestion, setCurrentQuestion] = useState<Question | null>(null);
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [showExplanation, setShowExplanation] = useState(false);

  // Profil Regu
  const teamsPreset: { [key: string]: Team } = {
    A: { id: 'A', name: teamNames.A || 'Regu A', symbol: '🚀', color: 'bg-blue-600', badgeBg: 'bg-blue-900/80', badgeText: 'text-blue-300', borderColor: 'border-blue-500' },
    B: { id: 'B', name: teamNames.B || 'Regu B', symbol: '⚡', color: 'bg-rose-600', badgeBg: 'bg-rose-900/80', badgeText: 'text-rose-300', borderColor: 'border-rose-500' },
    C: { id: 'C', name: teamNames.C || 'Regu C', symbol: '🛡️', color: 'bg-emerald-600', badgeBg: 'bg-emerald-900/80', badgeText: 'text-emerald-300', borderColor: 'border-emerald-500' },
    D: { id: 'D', name: teamNames.D || 'Regu D', symbol: '🎯', color: 'bg-amber-600', badgeBg: 'bg-amber-900/80', badgeText: 'text-amber-300', borderColor: 'border-amber-500' },
  };

  const activeTeamsList = Object.keys(teamsPreset).slice(0, teamCount);
  const currentTurnKey = activeTeamsList[currentTeamIndex];
  const currentTeam = teamsPreset[currentTurnKey];

  // Algoritma Cek Kemenangan Garis Terhubung
  const checkWin = (currentBoard: BoardCell[], teamId: string, size: number) => {
    const checkConnection = (startCells: BoardCell[], isTargetReached: (cell: BoardCell) => boolean) => {
      let queue = [...startCells];
      let visited = new Set(queue.map(c => c.id));

      while (queue.length > 0) {
        const curr = queue.shift()!;
        if (isTargetReached(curr)) return true;

        const dirs = [[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[-1,1],[1,-1],[1,1]];
        for (const [dr, dc] of dirs) {
          const nr = curr.row + dr, nc = curr.col + dc;
          if (nr >= 0 && nr < size && nc >= 0 && nc < size) {
            const neighbor = currentBoard.find(c => c.row === nr && c.col === nc);
            if (neighbor && neighbor.owner === teamId && !visited.has(neighbor.id)) {
              visited.add(neighbor.id);
              queue.push(neighbor);
            }
          }
        }
      }
      return false;
    };

    const topCells = currentBoard.filter(c => c.row === 0 && c.owner === teamId);
    if (checkConnection(topCells, (c) => c.row === size - 1)) return true;

    const leftCells = currentBoard.filter(c => c.col === 0 && c.owner === teamId);
    if (checkConnection(leftCells, (c) => c.col === size - 1)) return true;

    return false;
  };

  // 1. Panggil AI untuk Generate Soal -> Masuk ke LAYAR REVIEW
  const handleGenerateQuestions = async () => {
    setIsGenerating(true);
    try {
      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic, subtopics, depth, difficulty, gridSize }),
      });

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Gagal memuat soal AI');

      setRawQuestions(data.questions);
      setGameState('REVIEW'); // Masuk ke Layar Review Guru!
    } catch (error: any) {
      alert(`Detail Error: ${error.message || error}`);
    } finally {
      setIsGenerating(false);
    }
  };

  // 2. Fungsi Hapus Soal dari Daftar Review
  const handleDeleteQuestion = (indexToDelete: number) => {
    const updated = rawQuestions.filter((_, idx) => idx !== indexToDelete);
    setRawQuestions(updated);
  };

  // 3. Guru Mengkonfirmasi Soal Terpilih & Memulai Game Permainan
  const handleConfirmAndStartGame = () => {
    if (rawQuestions.length < gridSize * gridSize) {
      alert(`Jumlah soal (${rawQuestions.length}) kurang dari total petak papan (${gridSize * gridSize}). Silakan generate ulang atau tambah topik!`);
      return;
    }

    // Full Shuffle Soal Terpilih
    const shuffled = [...rawQuestions].sort(() => Math.random() - 0.5);
    setAvailableQuestions(shuffled);

    // Inisialisasi Papan Kosong
    const newBoard: BoardCell[] = [];
    for (let r = 0; r < gridSize; r++) {
      for (let c = 0; c < gridSize; c++) {
        newBoard.push({ id: r * gridSize + c, row: r, col: c, owner: null });
      }
    }

    setBoard(newBoard);
    setScores({ A: 0, B: 0, C: 0, D: 0 });
    setCurrentTeamIndex(0);
    setWinner(null);
    setGameState('PLAYING');
  };

  // Klik Petak -> Ambil Soal Teratas dari Tumpukan Pool
  const handleCellClick = (cell: BoardCell) => {
    if (cell.owner === currentTurnKey) return; // Tidak bisa klik milik sendiri
    if (availableQuestions.length === 0) {
      alert("Bank Soal Habis!");
      return;
    }

    const nextQ = availableQuestions[0]; // Ambil soal teratas
    setCurrentQuestion(nextQ);
    setActiveCell(cell);
    setSelectedOption(null);
    setShowExplanation(false);
  };

  // Jawab Soal -> Soal Tersebut Langsung Dibuang dari Pool
  const handleAnswer = (optionKey: string) => {
    if (!currentQuestion || !activeCell || showExplanation) return;
    setSelectedOption(optionKey);
    setShowExplanation(true);

    if (optionKey === currentQuestion.correct) {
      const updatedBoard = board.map((c) => c.id === activeCell.id ? { ...c, owner: currentTurnKey } : c);
      setBoard(updatedBoard);
      setScores((prev) => ({ ...prev, [currentTurnKey]: (prev[currentTurnKey] || 0) + 1 }));

      if (checkWin(updatedBoard, currentTurnKey, gridSize)) {
        setWinner(currentTurnKey);
      }
    }

    // Buang soal yang sudah dijawab (baik benar maupun salah) dari tumpukan pool
    setAvailableQuestions((prev) => prev.slice(1));
  };

  const handleNextTurn = () => {
    setActiveCell(null);
    setCurrentQuestion(null);
    setSelectedOption(null);
    setShowExplanation(false);

    if (winner) {
      setGameState('GAMEOVER');
    } else {
      setCurrentTeamIndex((prev) => (prev + 1) % teamCount);
    }
  };

  return (
    <main className={`bg-slate-950 text-slate-100 flex flex-col items-center p-2 md:p-4 ${gameState === 'PLAYING' || gameState === 'GAMEOVER' ? 'h-screen w-screen overflow-hidden' : 'min-h-screen justify-center'}`}>
      
      <header className={`text-center shrink-0 ${gameState === 'PLAYING' ? 'mb-2' : 'mb-6'}`}>
        <h1 className={`${gameState === 'PLAYING' ? 'text-2xl md:text-3xl' : 'text-4xl md:text-5xl'} font-extrabold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 transition-all`}>
          PHYSICS CONNECTION BATTLE
        </h1>
        {gameState !== 'PLAYING' && (
          <p className="text-slate-400 text-sm mt-1">Aplikasi Game Edukasi Fisika Interaktif Berbasis AI</p>
        )}
      </header>

      {/* 1. HOME SCREEN */}
      {gameState === 'HOME' && (
        <div className="w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl p-8 shadow-2xl text-center space-y-6">
          <div className="space-y-2">
            <span className="text-4xl">⚡</span>
            <h2 className="text-2xl font-black text-white">Selamat Datang di Arena Battle Fisika!</h2>
            <p className="text-slate-300 text-sm leading-relaxed max-w-lg mx-auto">
              Uji pemahaman konsep Fisika siswa melalui permainan perebutan petak papan interaktif. Soal-soal dan diagram fisika ter-generate secara dinamis menggunakan AI Gemini.
            </p>
          </div>
          <button onClick={() => setGameState('SETUP')} className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 text-white font-bold py-4 rounded-xl shadow-lg transition-all active:scale-95 text-lg">
            Mulai Pengaturan Game →
          </button>
        </div>
      )}

      {/* 2. SETUP SCREEN */}
      {gameState === 'SETUP' && (
        <div className="w-full max-w-xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl overflow-y-auto max-h-[85vh]">
          <div className="flex justify-between items-center mb-4 border-b border-slate-800 pb-2">
            <h2 className="text-xl font-bold text-blue-400">⚙️ Pengaturan Pembelajaran & Game</h2>
            <button onClick={() => setGameState('HOME')} className="text-xs text-slate-400 hover:text-white">← Kembali</button>
          </div>
          <div className="space-y-3">
            <div><label className="block text-sm font-semibold text-slate-300 mb-1">Topik Utama Fisika</label><input type="text" value={topic} onChange={(e) => setTopic(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white" /></div>
            <div><label className="block text-sm font-semibold text-slate-300 mb-1">Subtopik / Cakupan Materi</label><textarea value={subtopics} onChange={(e) => setSubtopics(e.target.value)} rows={2} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white" /></div>
            <div className="grid grid-cols-2 gap-3">
              <div><label className="block text-sm font-semibold text-slate-300 mb-1">Level Kognitif</label><select value={depth} onChange={(e) => setDepth(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"><option value="C2 - Pemahaman">C2 - Pemahaman</option><option value="C3 - Aplikasi">C3 - Aplikasi</option><option value="C4 - Analisis">C4 - Analisis (HOTS)</option></select></div>
              <div><label className="block text-sm font-semibold text-slate-300 mb-1">Tingkat Kesulitan</label><select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded-lg p-2 text-white"><option value="Mudah">Mudah</option><option value="Sedang">Sedang</option><option value="Sangat Sulit">Sangat Sulit</option></select></div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1">Jumlah Regu</label>
              <div className="grid grid-cols-3 gap-2 mb-2">
                {[2, 3, 4].map((count) => (<button key={count} type="button" onClick={() => setTeamCount(count)} className={`py-1.5 rounded-lg font-bold border text-sm ${teamCount === count ? 'bg-blue-600 border-blue-400 text-white' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>{count} Regu</button>))}
              </div>
              <div className="grid grid-cols-2 gap-2 bg-slate-950 p-2 rounded-xl border border-slate-800">
                {activeTeamsList.map((teamKey) => (<div key={teamKey}><label className="text-[10px] text-slate-400 font-semibold block">{teamsPreset[teamKey].symbol} Nama Regu {teamKey}</label><input type="text" value={teamNames[teamKey]} onChange={(e) => setTeamNames({ ...teamNames, [teamKey]: e.target.value })} className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1 text-xs text-white" /></div>))}
              </div>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-300 mb-1">Ukuran Papan</label>
              <div className="grid grid-cols-3 gap-2">
                {[4, 5, 6].map((size) => (<button key={size} type="button" onClick={() => setGridSize(size)} className={`py-2 rounded-lg font-bold border text-sm ${gridSize === size ? 'bg-blue-600 border-blue-400 text-white' : 'bg-slate-950 border-slate-800 text-slate-400'}`}>{size} × {size}</button>))}
              </div>
            </div>
            <button onClick={handleGenerateQuestions} disabled={isGenerating} className="w-full mt-2 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold py-3 rounded-xl shadow-lg active:scale-95 disabled:opacity-50">
              {isGenerating ? '⏳ Meracik Soal dengan AI...' : '🔍 Generate & Review Soal AI'}
            </button>
          </div>
        </div>
      )}

      {/* MODAL LOADING GENERATE */}
      {isGenerating && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-md flex flex-col items-center justify-center z-50">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-blue-500 mb-4"></div>
          <h3 className="text-2xl font-black text-white">Meracik Soal Fisika...</h3>
          <p className="text-slate-400 mt-2 text-center">Mesin AI Gemini sedang menyusun bank soal khusus Bapak.</p>
        </div>
      )}

      {/* 3. LAYAR REVIEW GURU (TEACHER APPROVAL SCREEN) */}
      {gameState === 'REVIEW' && (
        <div className="w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl flex flex-col max-h-[88vh]">
          <div className="flex justify-between items-center mb-4 border-b border-slate-800 pb-3 shrink-0">
            <div>
              <h2 className="text-xl font-bold text-blue-400">📋 Review & Cukur Soal AI</h2>
              <p className="text-xs text-slate-400">
                Total {rawQuestions.length} Soal Ter-generate (Kebutuhan Papan: Minimal {gridSize * gridSize} Soal).
              </p>
            </div>
            <div className="flex space-x-2">
              <button onClick={() => setGameState('SETUP')} className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg text-xs font-semibold">
                ← Edit Topik
              </button>
              <button onClick={handleConfirmAndStartGame} className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-bold shadow-lg shadow-emerald-900/40">
                🚀 Mulai Permainan ({rawQuestions.length} Soal Siap)
              </button>
            </div>
          </div>

          {/* DAFTAR SOAL BISA DI-SCROLL */}
          <div className="flex-1 overflow-y-auto space-y-4 pr-2">
            {rawQuestions.map((q, idx) => (
              <div key={idx} className="bg-slate-950 p-4 rounded-xl border border-slate-800 relative group">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs font-bold bg-blue-900/80 text-blue-300 border border-blue-700 px-2.5 py-0.5 rounded-full">
                    Soal #{idx + 1} • {q.concept || 'Fisika'}
                  </span>
                  <button
                    onClick={() => handleDeleteQuestion(idx)}
                    className="text-xs text-rose-400 hover:text-rose-300 bg-rose-950/60 hover:bg-rose-900 border border-rose-800 px-2.5 py-1 rounded-lg font-semibold transition-all"
                  >
                    🗑️ Buang Soal Ini
                  </button>
                </div>

                <p className="text-sm md:text-base font-medium text-slate-100 mb-3">{q.question}</p>

                {/* SVG Diagram jika ada */}
                {q.svgDiagram && (
                  <div className="my-2 p-2 bg-slate-900 rounded-lg border border-slate-800 flex justify-center text-blue-400" dangerouslySetInnerHTML={{ __html: q.svgDiagram }} />
                )}

                {/* Opsi pilihan */}
                <div className="grid grid-cols-2 gap-2 text-xs text-slate-300 mb-2">
                  {Object.entries(q.options).map(([k, v]) => (
                    <div key={k} className={`p-2 rounded border ${k === q.correct ? 'bg-emerald-950/80 border-emerald-600 text-emerald-200 font-bold' : 'bg-slate-900 border-slate-800'}`}>
                      <span className="font-bold mr-1">{k}.</span> {v}
                    </div>
                  ))}
                </div>

                <p className="text-[11px] text-slate-400 bg-slate-900/60 p-2 rounded border border-slate-800/80">
                  <strong className="text-blue-400">Pembahasan:</strong> {q.explanation}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. PLAYING SCREEN (LAYOUT ANTI SCROLL) */}
      {gameState === 'PLAYING' && (
        <div className="w-full max-w-5xl flex flex-col flex-1 min-h-0">
          <div className="w-full shrink-0 mb-2">
            <div className="text-center mb-1">
              <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Giliran: </span>
              <span className={`text-xs md:text-sm font-black px-3 py-0.5 rounded-full ${currentTeam.badgeBg} ${currentTeam.badgeText} border ${currentTeam.borderColor}`}>
                {currentTeam.symbol} {currentTeam.name}
              </span>
            </div>
            <div className={`grid gap-2 w-full`} style={{ gridTemplateColumns: `repeat(${teamCount}, minmax(0, 1fr))` }}>
              {activeTeamsList.map((key) => {
                const t = teamsPreset[key];
                return (
                  <div key={key} className={`p-1.5 md:p-2 rounded-xl border text-center transition-all ${key === currentTurnKey ? `${t.badgeBg} ${t.borderColor} ring-1 ring-offset-1 ring-offset-slate-950` : 'bg-slate-900 border-slate-800 opacity-60'}`}>
                    <h3 className={`text-[10px] md:text-xs font-bold line-clamp-1 ${t.badgeText}`}>{t.symbol} {t.name}</h3>
                    <p className="text-lg md:text-2xl font-black text-white leading-none">{scores[key] || 0}</p>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 w-full flex items-center justify-center min-h-0 p-1 pb-2">
            <div
              className="grid gap-1 md:gap-2 w-full max-w-[min(100%,_68vh)] aspect-square bg-slate-900 p-2 md:p-3 rounded-2xl border border-slate-800 shadow-2xl mx-auto"
              style={{ gridTemplateColumns: `repeat(${gridSize}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${gridSize}, minmax(0, 1fr))` }}
            >
              {board.map((cell) => {
                const isOwned = cell.owner !== null;
                const ownerTeam = isOwned ? teamsPreset[cell.owner!] : null;
                const isOwnedByCurrentTeam = cell.owner === currentTurnKey;
                
                let cellStyle = 'bg-slate-950 border-slate-800 hover:border-slate-600 text-slate-500 hover:text-white';
                if (isOwned && ownerTeam) cellStyle = `${ownerTeam.color} ${ownerTeam.borderColor} text-white shadow-lg`;

                return (
                  <button
                    key={cell.id}
                    onClick={() => handleCellClick(cell)}
                    disabled={isOwnedByCurrentTeam} 
                    className={`group aspect-square rounded-lg md:rounded-xl border-2 flex items-center justify-center p-1 transition-all transform ${isOwnedByCurrentTeam ? '' : 'hover:scale-105 cursor-pointer'} shadow-sm ${cellStyle}`}
                  >
                    {isOwned && ownerTeam ? (
                      <span className="text-3xl md:text-5xl lg:text-6xl drop-shadow-md">{ownerTeam.symbol}</span>
                    ) : (
                      <span className="text-2xl md:text-4xl font-black transition-colors">{cell.id + 1}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="shrink-0 text-center pb-2 flex flex-col items-center justify-center">
            <p className="text-[10px] md:text-xs font-medium text-slate-500 tracking-wider">
              Game developed by <span className="font-bold text-slate-400">pakgurutri</span> <span className="text-[9px] opacity-75">@2026</span>
            </p>
            <button onClick={() => setGameState('SETUP')} className="mt-1 text-[10px] md:text-xs text-slate-500 hover:text-slate-300 underline transition-all">
              ← Kembali ke Pengaturan
            </button>
          </div>
        </div>
      )}

      {/* 5. MODAL SOAL INTERAKTIF JUMBO */}
      {activeCell && currentQuestion && (
        <div className="fixed inset-0 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 z-[60]">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 md:p-8 w-11/12 max-w-5xl shadow-2xl max-h-[90vh] overflow-y-auto">
            
            <div className="flex justify-between items-center mb-6">
              <span className="bg-slate-800 text-slate-300 text-sm md:text-base font-bold px-4 py-2 rounded-full border border-slate-700">
                {activeCell.owner ? `⚠️ Merebut Petak ${teamsPreset[activeCell.owner].name}!` : `Petak #${activeCell.id + 1}`}
              </span>
              <span className={`text-sm md:text-base font-bold px-4 py-2 rounded-full ${currentTeam.badgeBg} ${currentTeam.badgeText} border ${currentTeam.borderColor}`}>
                Giliran: {currentTeam.symbol} {currentTeam.name}
              </span>
            </div>

            {/* TEKS SOAL (JUMBO) */}
            <div className="bg-slate-950 p-6 md:p-8 rounded-2xl border border-slate-800 mb-6 shadow-inner">
              <p className="text-xl md:text-2xl lg:text-3xl leading-relaxed text-slate-100 font-semibold text-center">
                {currentQuestion.question}
              </p>
              
              {currentQuestion.svgDiagram && (
                <div className="my-6 p-4 bg-slate-900 rounded-xl border border-slate-800 flex justify-center items-center overflow-x-auto text-blue-400" dangerouslySetInnerHTML={{ __html: currentQuestion.svgDiagram }} />
              )}
            </div>

            {/* OPSI PILIHAN GANDA (JUMBO) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
              {Object.entries(currentQuestion.options).map(([key, value]) => {
                let btnStyle = 'bg-slate-950 border-slate-800 text-slate-200 hover:border-slate-600 hover:bg-slate-800';
                if (showExplanation) {
                  if (key === currentQuestion.correct) btnStyle = 'bg-emerald-900/80 border-emerald-500 text-emerald-200 ring-2 ring-emerald-500 font-bold';
                  else if (key === selectedOption) btnStyle = 'bg-rose-900/80 border-rose-500 text-rose-200 font-bold';
                  else btnStyle = 'bg-slate-950 border-slate-800 text-slate-500 opacity-40';
                }
                return (
                  <button key={key} onClick={() => handleAnswer(key)} disabled={showExplanation} className={`w-full p-5 md:p-6 rounded-2xl border text-left transition-all flex items-center space-x-4 ${btnStyle}`}>
                    <span className="font-extrabold px-4 py-2 rounded-lg bg-slate-800 text-base md:text-lg text-slate-300 shadow-sm">{key}</span>
                    <span className="text-lg md:text-xl lg:text-2xl font-medium leading-normal">{value}</span>
                  </button>
                );
              })}
            </div>

            {/* PEMBAHASAN SOAL */}
            {showExplanation && (
              <div className="bg-slate-950 p-6 rounded-2xl border border-slate-800 mt-6 space-y-4">
                <div className="flex items-center space-x-2">
                  <span className={`text-xl md:text-2xl font-bold ${selectedOption === currentQuestion.correct ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {selectedOption === currentQuestion.correct ? '✅ Jawaban Benar! (+1 Poin)' : '❌ Jawaban Kurang Tepat!'}
                  </span>
                </div>
                <p className="text-base md:text-lg text-slate-300 leading-relaxed bg-slate-900/80 p-4 md:p-5 rounded-xl border border-slate-800">
                  <strong className="text-blue-400 block mb-2 text-lg md:text-xl">💡 Pembahasan Fisika:</strong>
                  {currentQuestion.explanation}
                </p>
                <button onClick={handleNextTurn} className={`w-full ${currentTeam.color} hover:brightness-110 text-white font-bold text-lg md:text-xl py-4 md:py-5 rounded-xl transition-all shadow-lg`}>
                  {winner ? 'LIHAT HASIL KEMENANGAN 🏆' : 'Tutup & Lanjut ke Giliran Berikutnya →'}
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. GAMEOVER SCREEN */}
      {gameState === 'GAMEOVER' && winner && (
        <div className="fixed inset-0 bg-slate-950/95 backdrop-blur-xl flex flex-col items-center justify-center z-50 p-4 text-center">
          <div className="text-6xl md:text-8xl mb-6 animate-bounce">{teamsPreset[winner].symbol}</div>
          <h2 className={`text-4xl md:text-6xl font-black mb-4 ${teamsPreset[winner].badgeText} drop-shadow-lg`}>
            KEMENANGAN {teamsPreset[winner].name.toUpperCase()}!
          </h2>
          <p className="text-slate-300 text-lg md:text-xl mb-8 max-w-lg">
            Luar biasa! Regu {teamsPreset[winner].name} berhasil merangkai garis koneksi fisika tanpa putus di atas papan!
          </p>
          
          <div className="flex space-x-4">
            <button onClick={() => setGameState('PLAYING')} className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-white rounded-xl border border-slate-700 font-bold transition-all">
              👁️ Lihat Papan Akhir
            </button>
            <button onClick={() => setGameState('SETUP')} className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold shadow-lg shadow-blue-900/50 transition-all transform hover:scale-105">
              🎮 Main Mode Baru
            </button>
          </div>
        </div>
      )}
    </main>
  );
}