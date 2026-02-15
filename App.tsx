
import React, { useState, useRef, useEffect } from 'react';
import { Message } from './types';
import { getGeminiResponse } from './geminiService';
import { GoogleGenAI } from "@google/genai";

const STORAGE_KEY = 'gemini_chat_history_v2';

const App: React.FC = () => {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [messages, setMessages] = useState<Message[]>(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return parsed.map((m: any) => ({
          ...m,
          timestamp: new Date(m.timestamp)
        }));
      } catch (e) { return []; }
    }
    return [{
      role: 'model',
      text: 'Olá! Sou o seu Comando Gemini. Posso controlar funções do seu telemóvel como lanterna, bateria, localização e muito mais. O que queres que eu execute agora? ⚡📱',
      timestamp: new Date()
    }];
  });

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [themeColor, setThemeColor] = useState('bg-slate-900');
  const [videoTrack, setVideoTrack] = useState<MediaStreamTrack | null>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const executeDeviceAction = async (name: string, args: any): Promise<string> => {
    try {
      switch (name) {
        case 'vibrar_dispositivo':
          if ('vibrate' in navigator) {
            navigator.vibrate(args.duracao || 200);
            return "📱 Telemóvel vibrado.";
          }
          return "Vibração não suportada neste browser.";

        case 'pegar_localizacao':
          return new Promise((resolve) => {
            navigator.geolocation.getCurrentPosition(
              (pos) => resolve(`📍 Localização: Lat ${pos.coords.latitude.toFixed(4)}, Lng ${pos.coords.longitude.toFixed(4)}`),
              (err) => resolve(`❌ Erro de GPS: ${err.message}`),
              { enableHighAccuracy: true }
            );
          });

        case 'verificar_bateria':
          if ('getBattery' in navigator) {
            const battery: any = await (navigator as any).getBattery();
            return `🔋 Bateria: ${Math.round(battery.level * 100)}% - ${battery.charging ? 'A carregar' : 'Descarregando'}.`;
          }
          return "Não consigo aceder à informação da bateria.";

        case 'falar_texto':
          if ('speechSynthesis' in window) {
            const utterance = new SpeechSynthesisUtterance(args.texto);
            utterance.lang = 'pt-PT'; // ou 'pt-BR'
            window.speechSynthesis.speak(utterance);
            return `🗣️ Falei: "${args.texto}"`;
          }
          return "Síntese de voz não disponível.";

        case 'gerenciar_lanterna':
          try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            const track = stream.getVideoTracks()[0];
            setVideoTrack(track);
            const capabilities: any = track.getCapabilities();
            if (capabilities.torch) {
              await track.applyConstraints({ advanced: [{ torch: args.ligar }] } as any);
              return args.ligar ? "🔦 Lanterna ligada!" : "🔦 Lanterna desligada.";
            }
            return "Este telemóvel não permite controlar a lanterna via browser.";
          } catch (e) {
            return "Erro ao tentar aceder ao flash.";
          }

        case 'mudar_tema':
          const c = args.cor.toLowerCase();
          if (c.includes('escuro') || c.includes('preto')) setThemeColor('bg-black');
          else if (c.includes('claro') || c.includes('branco')) setThemeColor('bg-white text-slate-900');
          else if (c.includes('azul')) setThemeColor('bg-blue-900');
          else if (c.includes('neon')) setThemeColor('bg-purple-900');
          else setThemeColor(`bg-slate-800`);
          return `🎨 Tema alterado para ${args.cor}.`;

        case 'enviar_notificacao':
          if (Notification.permission === 'default') await Notification.requestPermission();
          if (Notification.permission === 'granted') {
            new Notification(args.titulo, { body: args.mensagem, icon: 'https://cdn-icons-png.flaticon.com/512/4712/4712035.png' });
            return "🔔 Notificação enviada.";
          }
          return "Sem permissão para notificações.";

        case 'abrir_camera':
          await navigator.mediaDevices.getUserMedia({ video: true });
          return "📷 Câmera ativa.";

        case 'compartilhar_conteudo':
          if (navigator.share) {
            await navigator.share({ title: 'Comando Gemini', text: args.texto, url: args.url });
            return "📲 Menu de partilha aberto.";
          }
          return "Partilha não disponível.";

        default:
          return "Comando desconhecido.";
      }
    } catch (error: any) {
      return `❌ Erro na execução: ${error.message}`;
    }
  };

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;
    const userText = input.trim();
    setInput('');
    setIsLoading(true);

    const userMsg: Message = { role: 'user', text: userText, timestamp: new Date() };
    setMessages(prev => [...prev, userMsg]);

    try {
      const history = messages.slice(-10).map(m => ({
        role: m.role,
        parts: [{ text: m.text }]
      }));

      const response = await getGeminiResponse(history, userText);
      
      if (response.functionCalls && response.functionCalls.length > 0) {
        for (const call of response.functionCalls) {
          setMessages(prev => [...prev, {
            role: 'model',
            text: `⚙️ A executar comando: ${call.name.replace(/_/g, ' ')}...`,
            timestamp: new Date(),
            isAction: true
          }]);

          const resultText = await executeDeviceAction(call.name, call.args);
          
          const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
          const followUp = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: [
              ...history,
              { role: 'user', parts: [{ text: userText }] },
              { role: 'model', parts: [{ functionCall: call }] },
              { role: 'user', parts: [{ functionResponse: { name: call.name, response: { result: resultText } } }] }
            ],
            config: { systemInstruction: "Confirme a conclusão da tarefa de forma heróica e tecnológica em português." }
          });
          
          setMessages(prev => [...prev, {
            role: 'model',
            text: followUp.text || resultText,
            timestamp: new Date()
          }]);
        }
      } else {
        setMessages(prev => [...prev, {
          role: 'model',
          text: response.text || 'Não consegui processar o comando.',
          timestamp: new Date()
        }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, {
        role: 'model',
        text: 'Ocorreu um erro no servidor. Verifica a tua conexão.',
        timestamp: new Date()
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className={`fixed inset-0 flex flex-col transition-all duration-700 ${themeColor} text-white`}>
      {/* Header Estilizado */}
      <header className="p-4 glass flex items-center justify-between sticky top-0 z-20 border-b border-white/5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-xl shadow-blue-500/20">
            <i className="fa-solid fa-bolt-lightning text-xl animate-pulse"></i>
          </div>
          <div>
            <h1 className="font-extrabold text-lg tracking-tight">Comando Gemini</h1>
            <div className="flex items-center gap-1.5">
              <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-400' : 'bg-red-500'}`}></span>
              <span className="text-[10px] opacity-60 font-bold uppercase tracking-widest">
                {isOnline ? 'Pronto para Executar' : 'Offline'}
              </span>
            </div>
          </div>
        </div>
        <button onClick={() => setMessages([])} className="p-3 opacity-40 hover:opacity-100 transition-opacity">
          <i className="fa-solid fa-broom"></i>
        </button>
      </header>

      {/* Area do Chat */}
      <main className="flex-1 overflow-y-auto p-4 space-y-5 no-scrollbar">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} items-end gap-2`}>
            {msg.role === 'model' && (
              <div className="w-6 h-6 rounded-lg bg-blue-500/20 flex items-center justify-center text-[10px]">
                <i className="fa-solid fa-robot"></i>
              </div>
            )}
            <div className={`max-w-[85%] rounded-2xl px-5 py-3 shadow-md ${
              msg.role === 'user' 
                ? 'bg-blue-600 rounded-br-none' 
                : msg.isAction 
                  ? 'bg-white/5 border border-white/10 text-cyan-300 text-xs font-mono'
                  : 'bg-slate-800/80 backdrop-blur-md rounded-bl-none border border-white/5'
            }`}>
              <p className="text-sm leading-relaxed">{msg.text}</p>
              <p className="text-[9px] mt-2 opacity-30 text-right uppercase font-medium tracking-tighter">
                {msg.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </p>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start items-center gap-2">
            <div className="w-6 h-6 rounded-lg bg-blue-500/20 flex items-center justify-center">
              <i className="fa-solid fa-gear animate-spin text-[10px]"></i>
            </div>
            <div className="bg-slate-800/50 px-4 py-2 rounded-2xl flex gap-1.5">
              <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce"></span>
              <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce [animation-delay:0.2s]"></span>
              <span className="w-1.5 h-1.5 bg-cyan-400 rounded-full animate-bounce [animation-delay:0.4s]"></span>
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </main>

      {/* Ações de Atalho */}
      <div className="px-4 py-3 flex gap-2 overflow-x-auto no-scrollbar">
        {[
          { label: '🔋 Bateria', cmd: 'Quanto tenho de bateria?' },
          { label: '🔦 Lanterna', cmd: 'Liga a lanterna' },
          { label: '🗣️ Fala', cmd: 'Diz "Olá Mundo"' },
          { label: '📍 Onde estou?', cmd: 'Onde estou agora?' },
          { label: '🎨 Neon', cmd: 'Mudar tema para neon' }
        ].map((item) => (
          <button
            key={item.label}
            onClick={() => { setInput(item.cmd) }}
            className="whitespace-nowrap px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold hover:bg-white/10 transition-colors"
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Input */}
      <footer className="p-4 glass border-t border-white/5 pb-10">
        <div className="max-w-4xl mx-auto flex items-center gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Comanda o teu telemóvel..."
            className="flex-1 bg-black/40 border border-white/10 rounded-2xl px-5 py-4 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all placeholder:opacity-30"
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className={`w-14 h-14 rounded-2xl flex items-center justify-center transition-all ${
              input.trim() && !isLoading ? 'bg-blue-500 shadow-lg shadow-blue-500/40' : 'bg-slate-800 opacity-50'
            }`}
          >
            <i className="fa-solid fa-paper-plane text-xl"></i>
          </button>
        </div>
      </footer>
    </div>
  );
};

export default App;
