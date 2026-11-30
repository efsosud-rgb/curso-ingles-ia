import React, { useEffect, useRef, useState } from 'react';
import { CameraOff, User, Mic } from 'lucide-react';

interface UserCameraProps {
  cameraEnabled: boolean;
  isListening: boolean;
  transcript: string;
}

export const UserCamera: React.FC<UserCameraProps> = ({
  cameraEnabled,
  isListening,
  transcript,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;

    if (!cameraEnabled) {
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      return;
    }

    const startCamera = async () => {
      try {
        setHasError(false);
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } },
          audio: true,
        });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setHasError(true);
      }
    };

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach((track) => track.stop());
      }
    };
  }, [cameraEnabled]);

  return (
    <div className="relative w-full h-full bg-gradient-to-b from-slate-900 via-indigo-950/60 to-slate-950 flex items-center justify-center overflow-hidden">
      {cameraEnabled && !hasError ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover scale-x-[-1]"
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-3 text-slate-400 px-4 text-center">
          <div className="relative">
            {isListening && (
              <span className="absolute inset-0 rounded-full bg-violet-500/40 animate-pulse-ring" />
            )}
            <div className="w-20 h-20 rounded-full bg-slate-800/90 border border-slate-700 flex items-center justify-center shadow-xl">
              {cameraEnabled && hasError ? (
                <CameraOff className="w-8 h-8 text-slate-400" />
              ) : (
                <User className="w-9 h-9 text-violet-300" />
              )}
            </div>
          </div>
          <p className="text-xs text-slate-400 max-w-[220px]">
            {cameraEnabled && hasError
              ? 'Câmera indisponível neste navegador. Você pode continuar praticando por voz ou texto!'
              : 'Sua câmera está desligada. Clique no ícone de câmera abaixo para ativar.'}
          </p>
        </div>
      )}

      {/* Transcrição em tempo real do que o aluno está falando */}
      {(isListening || transcript) && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 w-[90%] max-w-md z-10">
          <div className="bg-black/70 backdrop-blur-md border border-violet-500/40 rounded-2xl px-4 py-2 text-center shadow-lg">
            <div className="flex items-center justify-center gap-2 text-xs text-violet-300 mb-0.5">
              <Mic className={`w-3.5 h-3.5 ${isListening ? 'text-rose-400 animate-pulse' : ''}`} />
              <span>{isListening ? 'Ouvindo você falar em inglês...' : 'Você disse:'}</span>
            </div>
            <p className="text-sm font-medium text-white">
              {transcript || '...'}
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
