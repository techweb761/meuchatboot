
import { GoogleGenAI, Type, FunctionDeclaration } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

export const deviceTools: FunctionDeclaration[] = [
  {
    name: 'vibrar_dispositivo',
    parameters: {
      type: Type.OBJECT,
      description: 'Faz o telemóvel vibrar para chamar atenção ou dar feedback.',
      properties: {
        duracao: {
          type: Type.NUMBER,
          description: 'Duração da vibração em milissegundos (padrão 200).',
        },
      },
    },
  },
  {
    name: 'pegar_localizacao',
    parameters: {
      type: Type.OBJECT,
      description: 'Obtém as coordenadas GPS atuais do utilizador.',
      properties: {},
    },
  },
  {
    name: 'verificar_bateria',
    parameters: {
      type: Type.OBJECT,
      description: 'Verifica o nível da bateria e se o telemóvel está a carregar.',
      properties: {},
    },
  },
  {
    name: 'falar_texto',
    parameters: {
      type: Type.OBJECT,
      description: 'Faz o telemóvel falar uma frase em voz alta.',
      properties: {
        texto: { type: Type.STRING, description: 'O texto que deve ser falado.' },
      },
      required: ['texto'],
    },
  },
  {
    name: 'gerenciar_lanterna',
    parameters: {
      type: Type.OBJECT,
      description: 'Liga ou desliga a lanterna (flash) do telemóvel.',
      properties: {
        ligar: { type: Type.BOOLEAN, description: 'True para ligar, False para desligar.' },
      },
      required: ['ligar'],
    },
  },
  {
    name: 'mudar_tema',
    parameters: {
      type: Type.OBJECT,
      description: 'Altera as cores da interface da aplicação.',
      properties: {
        cor: {
          type: Type.STRING,
          description: 'Nome da cor ou tema (ex: "escuro", "claro", "azul", "neon").',
        },
      },
      required: ['cor'],
    },
  },
  {
    name: 'enviar_notificacao',
    parameters: {
      type: Type.OBJECT,
      description: 'Envia uma notificação push para o sistema.',
      properties: {
        titulo: { type: Type.STRING, description: 'Título da notificação' },
        mensagem: { type: Type.STRING, description: 'Corpo da mensagem' },
      },
      required: ['titulo', 'mensagem'],
    },
  },
  {
    name: 'abrir_camera',
    parameters: {
      type: Type.OBJECT,
      description: 'Ativa a câmera frontal ou traseira.',
      properties: {},
    },
  },
  {
    name: 'compartilhar_conteudo',
    parameters: {
      type: Type.OBJECT,
      description: 'Abre o menu nativo de partilha/compartilhamento.',
      properties: {
        texto: { type: Type.STRING, description: 'Texto a partilhar' },
        url: { type: Type.STRING, description: 'Link opcional' },
      },
      required: ['texto'],
    },
  }
];

export const getGeminiResponse = async (history: any[], userMessage: string) => {
  const model = ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: [...history, { role: 'user', parts: [{ text: userMessage }] }],
    config: {
      systemInstruction: `Você é o "Comando Gemini", um assistente de elite que controla o telemóvel do usuário.
      Sua personalidade é prestativa, tecnológica e direta.
      Você deve falar sempre em PORTUGUÊS.
      Sua principal função é EXECUTAR ações no dispositivo. 
      Se o usuário disser "me fala onde estou", use 'pegar_localizacao'.
      Se disser "estou sem luz", use 'gerenciar_lanterna'.
      Se disser "fale olá", use 'falar_texto'.
      Sempre confirme a execução com uma frase amigável e emojis.`,
      tools: [{ functionDeclarations: deviceTools }],
    },
  });

  return model;
};
