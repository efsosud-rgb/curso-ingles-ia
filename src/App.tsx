import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  Camera,
  CameraOff,
  Languages,
  Send,
  Sparkles,
  ChevronDown,
  Keyboard,
  X,
  CheckCircle2,
} from 'lucide-react';
import { Avatar3D } from './components/Avatar3D';
import { UserCamera } from './components/UserCamera';
import { SCENARIOS, Scenario, generateTutorReply } from './data/scenarios';

interface SpeechRecognitionEvent extends Event {
  results: {
    [index: number]: {
      [index: number]: {
        transcript: string;
      };
      isFinal: boolean;
    };
    length: number;
  };
}

interface SpeechRecognitionInstance extends EventTarget {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: SpeechRecognitionEvent) => void) | null;
  onerror: ((event: Event) => void) | null;
  onend: (() => void) | null;
}

export function App() {
  const [scenario, setScenario] = useState<Scenario>(SCENARIOS[0]);
  const [showScenarios, setShowScenarios] = useState(false);

  const [tutorTextEn, setTutorTextEn] = useState(SCENARIOS[0].initialPromptEn);
  const [tutorTextPt, setTutorTextPt] = useState(SCENARIOS[0].initialPromptPt);
  const [suggestions, setSuggestions] = useState(SCENARIOS[0].suggestions);
  const [emotion, setEmotion] = useState<'happy' | 'curious' | 'encouraging'>('happy');
  const [correction, setCorrection] = useState<string | undefined>();
  const [tip, setTip] = useState<string | undefined>();

  const [showTranslation, setShowTranslation] = useState(true);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [transcript, setTranscript] = useState('');

  const [showTextInput, setShowTextInput] = useState(false);
  const [typedText, setTypedText] = useState('');
  const [callStarted, setCallStarted] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speakEnglish = (text: string) => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.96;
    utterance.pitch = 1.08;

    const voices = window.speechSynthesis.getVoices();
    const preferredVoice =
      voices.find((v) => v.lang.startsWith('en-US') && v.name.toLowerCase().includes('female')) ||
      voices.find((v) => v.lang.startsWith('en-US')) ||
      voices.find((v) => v.lang.startsWith('en'));
    if (preferredVoice) {
      utterance.voice = preferredVoice;
    }

    utterance.onstart = () => setIsSpeaking(true);
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);

    window.speechSynthesis.speak(utterance);
  };

  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleSelectScenario = (newScenario: Scenario) => {
    setScenario(newScenario);
    setShowScenarios(false);
    setTutorTextEn(newScenario.initialPromptEn);
    setTutorTextPt(newScenario.initialPromptPt);
    setSuggestions(newScenario.suggestions);
    setCorrection(undefined);
    setTip(undefined);
    setTranscript('');
    setEmotion('happy');
    speakEnglish(newScenario.initialPromptEn);
  };

  const processUserMessage = (text: string) => {
    const clean = text.trim();
    if (!clean) return;

    setTranscript(clean);
    const reply = generateTutorReply(clean, scenario.id);

    setTutorTextEn(reply.en);
    setTutorTextPt(reply.pt);
    setSuggestions(reply.suggestions);
    setCorrection(reply.correction);
    setTip(reply.tip);
    setEmotion(reply.emotion);

    speakEnglish(reply.en);
  };

  const toggleListening = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognition =
      (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionInstance }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => SpeechRecognitionInstance }).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setShowTextInput(true);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'en-US';
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalTranscript = '';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interim = '';
      for (let i = 0; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          finalTranscript += result[0].transcript;
        } else {
          interim += result[0].transcript;
        }
      }
      setTranscript(finalTranscript || interim);
    };

    recognition.onend = () => {
      setIsListening(false);
      if (finalTranscript.trim()) {
        processUserMessage(finalTranscript);
      }
    };

    recognition.onerror = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    setTranscript('');
    setIsListening(true);
    recognition.start();
  };

  const handleSendTyped = (e: React.FormEvent) => {
    e.preventDefault();
    if (!typedText.trim()) return;
    processUserMessage(typedText);
    setTypedText('');
    setShowTextInput(false);
  };

  const handleStartCall = () => {
    setCallStarted(true);
    setCameraEnabled(true);
    speakEnglish(tutorTextEn);
  };

  return (
    <div className="h-[100dvh] w-full bg-slate-950 flex items-center justify-center overflow-hidden">
      {/* Container estilo App Mobile / Split-Screen */}
      <div className="relative w-full h-full sm:max-w-[440px] sm:h-[94dvh] sm:rounded-[2rem] sm:border sm:border-slate-800/80 sm:shadow-2xl bg-slate-950 flex flex-col overflow-hidden">
        {/* Tela inicial para desbloquear áudio e câmera */}
        {!callStarted && (
          <div className="absolute inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex flex-col items-center justify-center p-6 text-center">
            <div className="w-28 h-28 rounded-full overflow-hidden border-2 border-violet-500 shadow-2xl mb-4">
              <img src="/tutor-maya.png" alt="Maya" className="w-full h-full object-cover object-top" />
            </div>
            <h1 className="text-xl font-bold text-white mb-1">Maya · Professora 3D</h1>
            <p className="text-xs text-slate-300 mb-6 max-w-[260px]">
              Clique abaixo para iniciar a videochamada em inglês com áudio e câmera ativados.
            </p>
            <button
              onClick={handleStartCall}
              className="px-6 py-3.5 rounded-full bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white font-semibold text-sm shadow-xl transition transform active:scale-95"
            >
              Iniciar Videochamada
            </button>
          </div>
        )}
        {/* Header flutuante */}
        <header className="absolute top-0 left-0 right-0 z-20 flex items-center justify-between px-4 pt-3 pb-2 bg-gradient-to-b from-black/70 to-transparent">
          <button
            onClick={() => setShowScenarios(!showScenarios)}
            className="flex items-center gap-2 bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/15 rounded-full px-3 py-1.5 text-xs font-medium text-white transition"
          >
            <span>{scenario.emoji}</span>
            <span>{scenario.title}</span>
            <span className="px-1.5 py-0.5 rounded-full bg-violet-500/30 text-violet-200 text-[10px] font-semibold">
              {scenario.level}
            </span>
            <ChevronDown className="w-3.5 h-3.5 text-slate-300" />
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTranslation(!showTranslation)}
              title="Mostrar/ocultar tradução"
              className={`p-2 rounded-full backdrop-blur-md border transition ${
                showTranslation
                  ? 'bg-violet-600/80 border-violet-400/50 text-white'
                  : 'bg-black/50 border-white/15 text-slate-300'
              }`}
            >
              <Languages className="w-4 h-4" />
            </button>
            <button
              onClick={() => speakEnglish(tutorTextEn)}
              title="Ouvir novamente"
              className="p-2 rounded-full bg-black/50 hover:bg-black/70 backdrop-blur-md border border-white/15 text-white transition"
            >
              <Volume2 className={`w-4 h-4 ${isSpeaking ? 'text-violet-400 animate-pulse' : ''}`} />
            </button>
          </div>
        </header>

        {/* Menu de Cenários */}
        {showScenarios && (
          <div className="absolute top-14 left-4 right-4 z-30 bg-slate-900/95 backdrop-blur-xl border border-slate-700/80 rounded-2xl p-2 shadow-2xl">
            <div className="flex items-center justify-between px-2 py-1.5 mb-1">
              <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                Escolha o cenário
              </span>
              <button onClick={() => setShowScenarios(false)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-1">
              {SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  onClick={() => handleSelectScenario(item)}
                  className={`w-full flex items-center justify-between p-2.5 rounded-xl text-left transition ${
                    scenario.id === item.id
                      ? 'bg-violet-600/30 border border-violet-500/50'
                      : 'hover:bg-slate-800/80'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="text-xl">{item.emoji}</span>
                    <div>
                      <p className="text-sm font-semibold text-white">{item.title}</p>
                      <p className="text-xs text-slate-400">{item.subtitle}</p>
                    </div>
                  </div>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-violet-300">
                    {item.level}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* METADE SUPERIOR: Professor Virtual 3D */}
        <div className="relative h-1/2 w-full border-b border-white/10">
          <Avatar3D
            isSpeaking={isSpeaking}
            isListening={isListening}
            speechText={tutorTextEn}
            emotion={emotion}
          />

          {/* Badge do Tutor */}
          <div className="absolute top-14 left-4 flex items-center gap-1.5 bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
            <span className={`w-2 h-2 rounded-full ${isSpeaking ? 'bg-emerald-400 animate-ping' : 'bg-emerald-400'}`} />
            <span className="text-[11px] font-medium text-white">Maya · AI Tutor 3D</span>
          </div>

          {/* Legendas Duplas (Inglês + Tradução) */}
          <div className="absolute bottom-3 left-3 right-3 z-10 flex flex-col items-center gap-1.5 pointer-events-none">
            <div className="bg-black/75 backdrop-blur-md px-3.5 py-2 rounded-2xl border border-white/15 shadow-lg max-w-[95%] text-center">
              <p className="text-sm sm:text-base font-bold text-white leading-snug">
                {tutorTextEn}
              </p>
            </div>
            {showTranslation && (
              <div className="bg-slate-900/80 backdrop-blur-md px-3 py-1 rounded-xl border border-white/10 max-w-[92%] text-center">
                <p className="text-xs text-slate-200 leading-snug">{tutorTextPt}</p>
              </div>
            )}
          </div>
        </div>

        {/* METADE INFERIOR: Câmera do Aluno + Feedback + Sugestões */}
        <div className="relative h-1/2 w-full flex flex-col">
          <UserCamera
            cameraEnabled={cameraEnabled}
            isListening={isListening}
            transcript={transcript}
          />

          {/* Feedback de Correção / Dica da IA */}
          {(correction || tip) && (
            <div className="absolute top-3 left-3 right-3 z-10 pointer-events-none">
              <div className="bg-amber-950/85 backdrop-blur-md border border-amber-500/40 rounded-xl px-3 py-2 flex items-start gap-2 shadow-lg">
                {correction ? (
                  <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <p className="text-xs text-amber-100 leading-snug">{correction || tip}</p>
              </div>
            </div>
          )}

          {/* Sugestões rápidas de resposta */}
          {!showTextInput && (
            <div className="absolute bottom-20 left-0 right-0 z-10 px-3">
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {suggestions.map((sug, idx) => (
                  <button
                    key={idx}
                    onClick={() => processUserMessage(sug.en)}
                    className="shrink-0 bg-slate-900/85 hover:bg-violet-600/80 backdrop-blur-md border border-white/15 rounded-2xl px-3 py-2 text-left transition max-w-[240px]"
                  >
                    <p className="text-xs font-semibold text-white truncate">{sug.en}</p>
                    {showTranslation && (
                      <p className="text-[10px] text-slate-300 truncate">{sug.pt}</p>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Campo de texto alternativo */}
          {showTextInput && (
            <form
              onSubmit={handleSendTyped}
              className="absolute bottom-20 left-3 right-3 z-20 flex items-center gap-2 bg-slate-900/95 backdrop-blur-md border border-violet-500/50 rounded-full p-1.5 pl-4 shadow-xl"
            >
              <input
                type="text"
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder="Digite sua resposta em inglês..."
                autoFocus
                className="flex-1 bg-transparent text-sm text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                type="submit"
                className="p-2 rounded-full bg-violet-600 hover:bg-violet-500 text-white transition"
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* Barra de Controles Inferior */}
          <div className="absolute bottom-0 left-0 right-0 z-20 px-6 pb-4 pt-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent flex items-center justify-between">
            <button
              onClick={() => setCameraEnabled(!cameraEnabled)}
              className={`p-3 rounded-full border transition ${
                cameraEnabled
                  ? 'bg-slate-800 border-white/20 text-white'
                  : 'bg-black/50 border-white/10 text-slate-400 hover:text-white'
              }`}
              title={cameraEnabled ? 'Desligar câmera' : 'Ligar câmera'}
            >
              {cameraEnabled ? <Camera className="w-5 h-5" /> : <CameraOff className="w-5 h-5" />}
            </button>

            <button
              onClick={toggleListening}
              className={`relative p-4 rounded-full shadow-xl transition transform active:scale-95 ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-500 text-white'
                  : 'bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-500 hover:to-fuchsia-500 text-white'
              }`}
              title={isListening ? 'Parar de ouvir' : 'Falar em inglês'}
            >
              {isListening ? <MicOff className="w-6 h-6" /> : <Mic className="w-6 h-6" />}
            </button>

            <button
              onClick={() => setShowTextInput(!showTextInput)}
              className={`p-3 rounded-full border transition ${
                showTextInput
                  ? 'bg-violet-600/80 border-violet-400 text-white'
                  : 'bg-black/50 border-white/10 text-slate-400 hover:text-white'
              }`}
              title="Digitar em inglês"
            >
              <Keyboard className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default App;
