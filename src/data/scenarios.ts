export type Level = 'A1' | 'A2' | 'B1' | 'B2';

export interface Scenario {
  id: string;
  title: string;
  subtitle: string;
  emoji: string;
  level: Level;
  tutorName: string;
  initialPromptEn: string;
  initialPromptPt: string;
  suggestions: { en: string; pt: string }[];
}

export interface TutorReply {
  en: string;
  pt: string;
  correction?: string;
  tip?: string;
  suggestions: { en: string; pt: string }[];
  emotion: 'happy' | 'curious' | 'encouraging';
}

export const SCENARIOS: Scenario[] = [
  {
    id: 'free-talk',
    title: 'Conversa Livre',
    subtitle: 'Bate-papo natural do dia a dia',
    emoji: '💬',
    level: 'A2',
    tutorName: 'Maya',
    initialPromptEn: "Hey there! I'm Maya, your AI English tutor. How is your day going so far?",
    initialPromptPt: 'Oi! Eu sou a Maya, sua tutora de inglês com IA. Como está sendo o seu dia até agora?',
    suggestions: [
      { en: "It's going great, thanks! And yours?", pt: 'Está ótimo, obrigado! E o seu?' },
      { en: "I'm a bit tired today, but ready to practice.", pt: 'Estou um pouco cansado hoje, mas pronto para praticar.' },
      { en: 'Can we talk about movies or music?', pt: 'Podemos falar sobre filmes ou música?' },
    ],
  },
  {
    id: 'coffee-shop',
    title: 'Cafeteria',
    subtitle: 'Pedindo café e fazendo perguntas',
    emoji: '☕',
    level: 'A1',
    tutorName: 'Maya',
    initialPromptEn: 'Welcome to Sunny Coffee! What can I get started for you today?',
    initialPromptPt: 'Bem-vindo ao Sunny Coffee! O que posso preparar para você hoje?',
    suggestions: [
      { en: 'Hi! Can I have an iced latte, please?', pt: 'Oi! Posso pedir um latte gelado, por favor?' },
      { en: 'What do you recommend?', pt: 'O que você recomenda?' },
      { en: 'Just a black coffee and a croissant.', pt: 'Só um café preto e um croissant.' },
    ],
  },
  {
    id: 'job-interview',
    title: 'Entrevista de Emprego',
    subtitle: 'Pratique respostas profissionais',
    emoji: '💼',
    level: 'B1',
    tutorName: 'Maya',
    initialPromptEn: 'Thanks for joining the interview today! Could you tell me a little bit about yourself?',
    initialPromptPt: 'Obrigado por participar da entrevista hoje! Você poderia me contar um pouco sobre você?',
    suggestions: [
      { en: "I'm a software developer with 3 years of experience.", pt: 'Sou desenvolvedor de software com 3 anos de experiência.' },
      { en: "I love solving problems and learning new technologies.", pt: 'Eu amo resolver problemas e aprender novas tecnologias.' },
      { en: 'What are the main responsibilities of this role?', pt: 'Quais são as principais responsabilidades dessa vaga?' },
    ],
  },
  {
    id: 'airport',
    title: 'Aeroporto & Viagem',
    subtitle: 'Check-in, imigração e embarque',
    emoji: '✈️',
    level: 'A2',
    tutorName: 'Maya',
    initialPromptEn: 'Good morning! May I see your passport and boarding pass, please?',
    initialPromptPt: 'Bom dia! Posso ver seu passaporte e cartão de embarque, por favor?',
    suggestions: [
      { en: 'Sure, here you go!', pt: 'Claro, aqui está!' },
      { en: 'Where is gate 14?', pt: 'Onde fica o portão 14?' },
      { en: 'Is the flight on time?', pt: 'O voo está no horário?' },
    ],
  },
];

export function generateTutorReply(userText: string, scenarioId: string): TutorReply {
  const lower = userText.toLowerCase().trim();
  let correction: string | undefined;
  let tip: string | undefined;

  // Detecção de erros comuns de falantes de português
  if (/\bi have \d+ years\b/i.test(lower)) {
    correction = 'Em inglês usamos "I am [idade] years old" em vez de "I have ... years".';
  } else if (/\bi am agree\b/i.test(lower)) {
    correction = 'Dica: "agree" já é verbo! Diga apenas "I agree" (sem "am").';
  } else if (/\bpeople is\b/i.test(lower)) {
    correction = 'Lembre-se: "people" é plural em inglês, então usamos "people are".';
  } else if (/\bfor me to\b/i.test(lower) && lower.includes('easy')) {
    tip = 'Ótima estrutura! Você também pode dizer "It’s easy for me".';
  }

  // Respostas contextuais
  if (lower.includes('tired') || lower.includes('cansado')) {
    return {
      en: "I totally understand! Practicing even when you're tired shows real dedication. What helped you relax lately?",
      pt: 'Eu entendo perfeitamente! Praticar mesmo cansado mostra muita dedicação. O que tem te ajudado a relaxar ultimamente?',
      correction,
      tip,
      emotion: 'encouraging',
      suggestions: [
        { en: 'I like watching series in English.', pt: 'Eu gosto de assistir séries em inglês.' },
        { en: 'Listening to music helps me a lot.', pt: 'Ouvir música me ajuda muito.' },
      ],
    };
  }

  if (lower.includes('latte') || lower.includes('coffee') || lower.includes('recommend')) {
    return {
      en: 'Great choice! Our caramel iced latte is super popular. Would you like any pastry with that, or just the drink?',
      pt: 'Ótima escolha! Nosso latte gelado de caramelo é super popular. Você gostaria de algum acompanhamento ou só a bebida?',
      correction,
      tip,
      emotion: 'happy',
      suggestions: [
        { en: 'Just the drink, thank you! How much is it?', pt: 'Só a bebida, obrigado! Quanto fica?' },
        { en: 'Yes, a chocolate muffin please.', pt: 'Sim, um muffin de chocolate por favor.' },
      ],
    };
  }

  if (lower.includes('developer') || lower.includes('experience') || lower.includes('job') || lower.includes('role')) {
    return {
      en: "That's awesome! Your background sounds really solid. Why are you interested in working with our team?",
      pt: 'Isso é incrível! Sua experiência parece muito sólida. Por que você tem interesse em trabalhar com a nossa equipe?',
      correction,
      tip,
      emotion: 'curious',
      suggestions: [
        { en: 'I admire your company culture and innovative projects.', pt: 'Admiro a cultura da empresa e os projetos inovadores.' },
        { en: 'I want to grow my skills in an international team.', pt: 'Quero desenvolver minhas habilidades em um time internacional.' },
      ],
    };
  }

  if (lower.includes('passport') || lower.includes('gate') || lower.includes('flight') || lower.includes('here you go')) {
    return {
      en: "Thank you! Everything looks good. Your flight is on time and boarding starts at Gate 14 in 20 minutes. Have a great trip!",
      pt: 'Obrigado! Está tudo certo. Seu voo está no horário e o embarque começa no Portão 14 em 20 minutos. Boa viagem!',
      correction,
      tip,
      emotion: 'happy',
      suggestions: [
        { en: 'Thank you so much! Have a nice day.', pt: 'Muito obrigado! Tenha um ótimo dia.' },
        { en: 'Where can I find a coffee shop near Gate 14?', pt: 'Onde posso achar uma cafeteria perto do Portão 14?' },
      ],
    };
  }

  if (lower.includes('movie') || lower.includes('music') || lower.includes('series')) {
    return {
      en: "Ooh, I love that topic! Watching movies with English subtitles is one of the best ways to learn. What's your favorite movie?",
      pt: 'Oba, eu amo esse assunto! Assistir filmes com legendas em inglês é uma das melhores formas de aprender. Qual é o seu filme favorito?',
      correction,
      tip,
      emotion: 'happy',
      suggestions: [
        { en: 'My favorite movie is Interstellar.', pt: 'Meu filme favorito é Interestelar.' },
        { en: 'I prefer action and sci-fi movies.', pt: 'Eu prefiro filmes de ação e ficção científica.' },
      ],
    };
  }

  if (scenarioId === 'coffee-shop') {
    return {
      en: 'Got it! That will be $5.50. Will you be paying by card or cash today?',
      pt: 'Entendido! Vai ficar $5,50. Você vai pagar com cartão ou dinheiro hoje?',
      correction,
      tip,
      emotion: 'happy',
      suggestions: [
        { en: 'By card, please.', pt: 'No cartão, por favor.' },
        { en: 'Here is my credit card.', pt: 'Aqui está meu cartão de crédito.' },
      ],
    };
  }

  return {
    en: "Nice! You're expressing yourself really well in English. Tell me more about that—what do you enjoy most about it?",
    pt: 'Legal! Você está se expressando muito bem em inglês. Me conte mais sobre isso — o que você mais gosta nisso?',
    correction,
    tip: tip ?? 'Tente responder usando frases completas para praticar a fluência!',
    emotion: 'encouraging',
    suggestions: [
      { en: 'I really enjoy learning new things every day.', pt: 'Eu realmente gosto de aprender coisas novas todo dia.' },
      { en: 'Could you ask me another question?', pt: 'Você poderia me fazer outra pergunta?' },
    ],
  };
}
