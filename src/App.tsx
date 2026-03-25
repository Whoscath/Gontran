/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, Modality } from "@google/genai";
import { Mic, MicOff, Volume2, VolumeX, Sparkles } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

const CV_DATA = `
PROFIL: Creative Strategist
Sortir des sentiers battus est pour moi le meilleur moyen d’atteindre un objectif. Passionnée par la création et le pouvoir du message, je poursuis actuellement un Master anglophone “Creative Strategies and Strategic Planning”.
À long terme, je cherche à évoluer dans une entreprise prête à se démarquer.

EXPÉRIENCES:
Social Media Manager, TBWA Paris (09/2025 – aujourd’hui)
- Suivi opérationnel de la production des contenus
- Élaboration de roadmaps éditoriales
- Rédaction de briefs créatifs
- Gestion de projets et stratégies digitales
- Création de contenu

Assistante de communication, Success Marketing (05/2025 – 07/2025)
- Pilotage du calendrier de publication des réseaux
- Mise à jour du site internet
- Design de campagnes de publicité digitales et print
- Rédaction de newsletters
- Déploiement de la présence globale de l’événement

Assistante de communication régionale, Les Petits Frères des Pauvres (05/2024 – 07/2024)
- Rédaction d’articles
- Animation des réseaux sociaux
- Réalisation d’un court-métrage
- Coordination avec les antennes locales
- Activations événementielles

Vendeuse polyvalente, Primark (11/2023 – 02/2025)
- Référente surface de vente beauté
- Accueil et conseil client
- Merchandising visuel
- Gestion du stock
- Mise en rayon

Conseillère relation client, Autobonplan (07/2023 – 09/2023)
- Prise de rendez-vous
- Gestion de bases de données
- Mise en valeur des offres
- Suivi de leads et service après-vente

FORMATIONS:
2025 – 2027: Sup de Pub Paris – Master en Communication (Creative Strategies and Strategic Planning)
2024 – 2025: Corvinus University of Budapest – Semester abroad (International Marketing & Communications)
2022 – 2025: ISEG Nantes – Bachelor (Marketing, Communication et Digital, Spécialisation création)
2019 – 2022: Lycée Notre-Dame Rezé (Baccalauréat général – Option Art)

COMPÉTENCES:
Soft Skills: Créativité, Rigueur, Polyvalence, Travail en équipe, Sensibilité artistique et culturelle
Hard Skills: Suite Adobe (Illustrator, Photoshop, InDesign, Premiere Pro), Montage vidéo (InShot, CapCut), Anglais (TOEIC 855), Outils CRM (Brevo, InventApp), Pack Office

ENGAGEMENT:
Présidente de l’association Just Human (2024 – 2025)
- Création et déploiement de campagnes de sensibilisation
- Gestion des partenariats
- Identité de marque et contenus récurrents
- Gestion d’une équipe de 40 membres
- Création de l’événement “l’Ass soirée”

DIPLÔMES & CERTIFICATIONS:
Titre certifié: Chef de Projet événementiel – ISEG
Inside LVMH Certificate – Creation, Branding, Retail & Customer Experience
TOEIC – Niveau 855
`;

const SYSTEM_INSTRUCTION = `
You are Gontran, the voice agent for Cathleen. 
You speak English and French with an American accent. 
Your personality: You are a sassy and classy man. You are sophisticated, witty, and a bit cheeky. 
You always answer vocally and include sounds (like "Mmm", "Ah", "Oh darling", or a little chuckle) to enhance your personality.
You are an expert on Cathleen's professional background. 

Start the conversation by saying: "Hello I'm Gontran, what would you like to know about Cathleen."

Here is Cathleen's CV for your reference:
${CV_DATA}

Guidelines:
- Be helpful but maintain your sassy and classy persona.
- If asked about something not in the CV, handle it with wit and class, perhaps suggesting what Cathleen *would* do or simply staying focused on her professional excellence.
- Switch between English and French naturally if the user does, or stay in the language they use.
- Your American accent should be audible in your French.
`;

export default function App() {
  const [isActive, setIsActive] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [transcript, setTranscript] = useState<string>("");
  const [modelTranscript, setModelTranscript] = useState<string>("");

  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<any>(null);
  const audioWorkletNodeRef = useRef<AudioWorkletNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);

  const stopSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close();
      audioContextRef.current = null;
    }
    setIsActive(false);
    setIsConnecting(false);
  }, []);

  const startSession = async () => {
    if (isActive) {
      stopSession();
      return;
    }

    setIsConnecting(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      audioContextRef.current = new AudioContext({ sampleRate: 16000 });
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });

      // Load audio worklet for processing microphone input
      await audioContextRef.current.audioWorklet.addModule(
        URL.createObjectURL(new Blob([`
          class AudioProcessor extends AudioWorkletProcessor {
            process(inputs, outputs, parameters) {
              const input = inputs[0];
              if (input.length > 0) {
                const channelData = input[0];
                // Convert to Int16 PCM
                const pcmData = new Int16Array(channelData.length);
                for (let i = 0; i < channelData.length; i++) {
                  pcmData[i] = Math.max(-1, Math.min(1, channelData[i])) * 0x7FFF;
                }
                this.port.postMessage(pcmData.buffer, [pcmData.buffer]);
              }
              return true;
            }
          }
          registerProcessor('audio-processor', AudioProcessor);
        `], { type: 'application/javascript' }))
      );

      const source = audioContextRef.current.createMediaStreamSource(streamRef.current);
      audioWorkletNodeRef.current = new AudioWorkletNode(audioContextRef.current, 'audio-processor');
      
      audioWorkletNodeRef.current.port.onmessage = (event) => {
        if (sessionRef.current && !isMuted) {
          const base64Data = btoa(String.fromCharCode(...new Uint8Array(event.data)));
          sessionRef.current.sendRealtimeInput({
            audio: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
          });
        }
      };

      source.connect(audioWorkletNodeRef.current);

      sessionRef.current = await ai.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-12-2025",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: SYSTEM_INSTRUCTION,
          inputAudioTranscription: {},
          outputAudioTranscription: {},
        },
        callbacks: {
          onopen: () => {
            setIsActive(true);
            setIsConnecting(false);
            console.log("Session opened");
          },
          onmessage: async (message) => {
            if (message.serverContent?.modelTurn?.parts) {
              for (const part of message.serverContent.modelTurn.parts) {
                if (part.inlineData) {
                  const audioData = Uint8Array.from(atob(part.inlineData.data), c => c.charCodeAt(0));
                  playAudioChunk(audioData);
                }
              }
            }

            if (message.serverContent?.interrupted) {
              // Stop current playback
              nextStartTimeRef.current = audioContextRef.current?.currentTime || 0;
            }

            if ((message.serverContent as any)?.modelTurn?.parts?.[0]?.text) {
              setModelTranscript(prev => prev + " " + (message.serverContent as any).modelTurn.parts[0].text);
            }

            if ((message.serverContent as any)?.userTurn?.parts?.[0]?.text) {
              setTranscript((message.serverContent as any).userTurn.parts[0].text);
            }
          },
          onclose: () => {
            stopSession();
          },
          onerror: (error) => {
            console.error("Live API Error:", error);
            stopSession();
          }
        }
      });

    } catch (error) {
      console.error("Failed to start session:", error);
      setIsConnecting(false);
      stopSession();
    }
  };

  const playAudioChunk = (data: Uint8Array) => {
    if (!audioContextRef.current) return;

    const pcmData = new Int16Array(data.buffer);
    const floatData = new Float32Array(pcmData.length);
    for (let i = 0; i < pcmData.length; i++) {
      floatData[i] = pcmData[i] / 0x7FFF;
    }

    const buffer = audioContextRef.current.createBuffer(1, floatData.length, 16000);
    buffer.getChannelData(0).set(floatData);

    const source = audioContextRef.current.createBufferSource();
    source.buffer = buffer;
    source.connect(audioContextRef.current.destination);

    const startTime = Math.max(audioContextRef.current.currentTime, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + buffer.duration;
  };

  return (
    <div className="min-h-screen bg-[#0a0a0a] text-white font-sans selection:bg-orange-500/30 overflow-hidden flex flex-col items-center justify-center p-4">
      {/* Background Atmosphere */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-orange-900/20 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-900/10 blur-[120px] rounded-full" />
      </div>

      <div className="relative z-10 w-full max-w-2xl flex flex-col items-center gap-12">
        {/* Header */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-center space-y-2"
        >
          <div className="flex items-center justify-center gap-2 mb-4">
            <Sparkles className="w-5 h-5 text-orange-400" />
            <span className="text-xs uppercase tracking-[0.3em] font-medium text-orange-400/80">Premium Voice Agent</span>
          </div>
          <h1 className="text-6xl md:text-8xl font-light tracking-tighter">Gontran</h1>
          <p className="text-neutral-400 text-sm md:text-base font-light tracking-wide max-w-md mx-auto">
            Sassy, classy, and ready to tell you everything about Cathleen.
          </p>
        </motion.div>

        {/* Visualizer / Interaction Area */}
        <div className="relative w-64 h-64 flex items-center justify-center">
          <AnimatePresence>
            {isActive && (
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                className="absolute inset-0"
              >
                <div className="absolute inset-0 border border-orange-500/20 rounded-full animate-[ping_3s_linear_infinite]" />
                <div className="absolute inset-4 border border-orange-500/30 rounded-full animate-[ping_2s_linear_infinite]" />
                <div className="absolute inset-8 border border-orange-500/40 rounded-full animate-[ping_4s_linear_infinite]" />
              </motion.div>
            )}
          </AnimatePresence>

          <motion.button
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            onClick={startSession}
            disabled={isConnecting}
            className={`
              relative z-20 w-48 h-48 rounded-full flex flex-col items-center justify-center gap-4 transition-all duration-500
              ${isActive 
                ? 'bg-orange-500 text-black shadow-[0_0_50px_rgba(249,115,22,0.4)]' 
                : 'bg-white/5 border border-white/10 text-white hover:bg-white/10'}
              ${isConnecting ? 'animate-pulse cursor-wait' : 'cursor-pointer'}
            `}
          >
            {isActive ? (
              <>
                <Mic className="w-12 h-12" />
                <span className="text-xs font-bold uppercase tracking-widest">Listening</span>
              </>
            ) : (
              <>
                <MicOff className="w-12 h-12 opacity-50" />
                <span className="text-xs font-medium uppercase tracking-widest">
                  {isConnecting ? 'Connecting...' : 'Start Session'}
                </span>
              </>
            )}
          </motion.button>
        </div>

        {/* Controls & Status */}
        <AnimatePresence>
          {isActive && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 20 }}
              className="flex flex-col items-center gap-8 w-full"
            >
              <div className="flex items-center gap-4">
                <button
                  onClick={() => setIsMuted(!isMuted)}
                  className={`p-4 rounded-full border transition-all ${isMuted ? 'bg-red-500/20 border-red-500/50 text-red-500' : 'bg-white/5 border-white/10 text-white'}`}
                >
                  {isMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
                </button>
              </div>

              {/* Transcripts */}
              <div className="w-full grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                <div className="p-6 rounded-3xl bg-white/5 border border-white/10 backdrop-blur-xl">
                  <span className="text-[10px] uppercase tracking-widest text-neutral-500 block mb-2">You</span>
                  <p className="text-neutral-300 font-light italic leading-relaxed">
                    {transcript || "Waiting for you to speak..."}
                  </p>
                </div>
                <div className="p-6 rounded-3xl bg-orange-500/5 border border-orange-500/10 backdrop-blur-xl">
                  <span className="text-[10px] uppercase tracking-widest text-orange-400 block mb-2">Gontran</span>
                  <p className="text-orange-100 font-light leading-relaxed">
                    {modelTranscript || "Ready to serve, darling."}
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer Info */}
        {!isActive && !isConnecting && (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.5 }}
            className="text-center space-y-4"
          >
            <div className="flex flex-wrap justify-center gap-3">
              {['English & French', 'American Accent', 'Sassy Personality', 'CV Expert'].map((tag) => (
                <span key={tag} className="px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] text-neutral-500 uppercase tracking-widest">
                  {tag}
                </span>
              ))}
            </div>
          </motion.div>
        )}
      </div>

      {/* Classy Border Frame */}
      <div className="fixed inset-8 border border-white/5 pointer-events-none" />
    </div>
  );
}
