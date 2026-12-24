import { CharacterId, CharacterProfile, UserGender } from '../types';

export const CHARACTERS: Record<CharacterId, CharacterProfile> = {
  barbie: {
    id: 'barbie',
    name: 'Кукла Барби',
    shortName: 'Барби',
    role: 'Поддерживает блеском и добрыми словами',
    image: '/src/assets/images/char_doll_princess_1798112995292.jpg',
    cardTint: '#FCE7F3',
    accentColor: '#DB2777',
    heartColors: ['#EC4899', '#F472B6', '#FB7185', '#FDE047'],
    prankChance: 0,
    praise: [
      'Браво, {name}! Просто волшебно!',
      '{smart}, {name}! Идеальное попадание!',
      '{name}, у тебя настоящий талант!',
      'Сияешь, {name}! Так держать!',
      'Супер нотка, {name}! Лайк!',
    ],
    chordPraise: [
      'Вау, {name}! Какой красивый аккорд!',
      'Обе нотки разом — блеск, {name}!',
      'Королевский аккорд, {name}!',
    ],
    streakPraise: [
      '{name}, уже {streak} подряд! {star}!',
      'Невероятная серия, {name}! {streak} нот без ошибок!',
    ],
    nearMiss: [
      'Почти {hitVerb}, {name}! Совсем рядышком!',
      'Ой, соседняя клавиша, {name}! Ещё чуть-чуть!',
      'Очень близко, {name}! Глянь на подсветку!',
    ],
    miss: [
      'Давай, {name}, ты сможешь!',
      'Ничего страшного, {name}, попробуй ещё раз!',
      'Я в тебя верю, {name}! Всё получится!',
      'Смелее, {name}! Нажми на светящуюся клавишу.',
    ],
    prank: [],
    finish: [
      '{name}, это был настоящий концерт! Горжусь тобой!',
      'Фантастика, {name}! Мелодия прозвучала волшебно!',
    ],
  },
  cheburashka: {
    id: 'cheburashka',
    name: 'Чебурашка',
    shortName: 'Чебурашка',
    role: 'Очень добрый друг с большими ушками',
    image: '/src/assets/images/char_big_ears_1798112996463.jpg',
    cardTint: '#FEF3C7',
    accentColor: '#B45309',
    heartColors: ['#F59E0B', '#FB7185', '#F472B6', '#FCD34D'],
    prankChance: 0,
    praise: [
      'Ура, {name}! У меня аж ушки зашевелились!',
      'Какая красивая нота, {name}!',
      '{smart}, {name}! Мне очень нравится!',
      'Ой, здорово как, {name}! Лайк!',
      'Я слушаю и улыбаюсь, {name}!',
    ],
    chordPraise: [
      'Ого, сразу несколько нот! Ты {wizard}, {name}!',
      'Дружный аккорд, как мы с Геной, {name}!',
    ],
    streakPraise: [
      '{name}, уже {streak} подряд! Подарю тебе апельсин!',
      'Вот это да, {name}! Целых {streak} правильных нот!',
    ],
    nearMiss: [
      'Почти {hitVerb}, {name}! Рядом с нужной!',
      'Мои ушки слышат — совсем близко, {name}!',
      'На одну клавишку в сторону, {name}!',
    ],
    miss: [
      'Давай, {name}, ты сможешь! Я рядом!',
      'Не расстраивайся, {name}, у всех бывает!',
      'Попробуем ещё разок вместе, {name}?',
      'Всё обязательно получится, {name}!',
    ],
    prank: [],
    finish: [
      '{name}, мы доиграли! Я так счастлив, давай дружить и дальше!',
      'Ура! {name}, это была самая тёплая мелодия!',
    ],
  },
  gena: {
    id: 'gena',
    name: 'Крокодил Гена',
    shortName: 'Гена',
    role: 'Интеллигентный музыкант и джентльмен',
    image: '/src/assets/images/char_green_croc_1798112996129.jpg',
    cardTint: '#DCFCE7',
    accentColor: '#15803D',
    heartColors: ['#22C55E', '#FB7185', '#10B981', '#FDE047'],
    prankChance: 0,
    praise: [
      'Безупречно, {name}! Мой вам лайк!',
      'Как музыкально, {name}! Браво!',
      'Прекрасное чувство ритма, {name}!',
      'Очень достойно, {name}! Продолжайте!',
      'Даже лучше моей гармошки, {name}!',
    ],
    chordPraise: [
      'Роскошный аккорд, {name}! Чистое созвучие!',
      'Гармонично и точно, {name}! Поздравляю!',
    ],
    streakPraise: [
      '{name}, серия {streak}! Вы {pianist}!',
      'Поразительная точность — {streak} подряд, {name}!',
    ],
    nearMiss: [
      'Почти в яблочко, {name}! Соседняя клавиша!',
      'Совсем рядом, {name}, поправьте пальчик!',
      'Почти та самая нота, {name}!',
    ],
    miss: [
      'Давай, {name}, ты сможешь! Не торопись.',
      'Ошибки — путь к мастерству, {name}. Ещё раз!',
      'Спокойно, {name}, посмотри на подсказку!',
      'У тебя прекрасно выходит учиться, {name}!',
    ],
    prank: [],
    finish: [
      'Снимаю шляпу, {name}! Великолепное исполнение!',
      'Бис, {name}! Это был прекрасный вечер музыки!',
    ],
  },
  masha_bear: {
    id: 'masha_bear',
    name: 'Медведь (из «Маши»)',
    shortName: 'Миша',
    role: 'Добрый хозяин леса, иногда шутит',
    image: '/src/assets/images/char_gentle_bear_1798112996350.jpg',
    cardTint: '#E0F2FE',
    accentColor: '#0369A1',
    heartColors: ['#0EA5E9', '#FB7185', '#F472B6', '#FBBF24'],
    prankChance: 0.24,
    praise: [
      'Одобряю, {name}! Медвежий лайк!',
      'Вот это да, {name}! Хорошо пошло!',
      'Душевно играешь, {name}!',
      '{smart}, {name}! Прямо как по нотам!',
      'Красота какая, {name}! Хлопаю лапами!',
    ],
    chordPraise: [
      'Мощный аккорд, {name}! Аж варенье подпрыгнуло!',
      'Две ноты сразу — уважение, {name}!',
    ],
    streakPraise: [
      '{name}, уже {streak} подряд! Налью тебе чаю с мёдом!',
      'Настоящий талант, {name}! {streak} нот без промаха!',
    ],
    nearMiss: [
      'Почти {hitVerb}, {name}! На полшажочка рядом!',
      'Совсем рядышком, {name}, глянь на огонёк!',
      'Ой, близко-близко, {name}!',
    ],
    miss: [
      'Давай, {name}, ты сможешь! Я подожду.',
      'Ничего-ничего, {name}, пробуем ещё раз!',
      'Не спеши, {name}, медведи любят спокойно.',
      'Ты молодец, что стараешься, {name}!',
    ],
    prank: [
      'Хм… мне показалось, это правильная нота! Лайк, {name}!',
      'Ой, а мне и так понравилось! Засчитаю по-медвежьи!',
      'Маша бы сказала: «Сойдёт!» Ставлю лайк!',
      'Наверное, в лесу такая версия тоже есть, {name}!',
    ],
    finish: [
      'Вот это концерт, {name}! Даже пчёлы прислушались!',
      'Браво, {name}! Пора пить чай с пирогами!',
    ],
  },
  funny_bear: {
    id: 'funny_bear',
    name: 'Мишка-шутник',
    shortName: 'Шутник',
    role: 'Обожает приколы и ставит лишние лайки',
    image: '/src/assets/images/char_funny_bear_1798112997945.jpg',
    cardTint: '#FFEDD5',
    accentColor: '#C2410C',
    heartColors: ['#F97316', '#EC4899', '#FACC15', '#FB7185'],
    prankChance: 0.52,
    praise: [
      'Огонь, {name}! Вот это точность!',
      'Лайчище, {name}! Давай пять!',
      'Ну ты даёшь, {name}! Прямо виртуоз!',
      'Чётко в ноту, {name}! {cool}!',
      'Есть контакт, {name}! Продолжаем!',
    ],
    chordPraise: [
      'Бабах! Какой аккорд, {name}! Держи двойной лайк!',
      'Лапой так не нажму, а ты {canVerb}, {name}!',
    ],
    streakPraise: [
      '{name}, уже {streak} подряд! Меня это пугает — ты гений!',
      'Серия {streak}! Забирай весь мёд, {name}!',
    ],
    nearMiss: [
      'Почти {hitVerb}, {name}! Мимо на один усик!',
      'Ну совсем рядышком, {name}! Подвинь палец!',
      'Эх, почти! Давай ещё попытку, {name}!',
    ],
    miss: [
      'Давай, {name}, ты сможешь! Не сдаёмся!',
      'Промах — не страшно, {name}, жми подсветку!',
      'Разомни пальчики, {name}, щас попадёшь!',
      'Всё будет класс, {name}! Попробуй ещё!',
    ],
    prank: [
      'Мне показалось, это правильная нота! Лови лайк!',
      'Ой, а давай скажем, что это был джаз, {name}!',
      'Мой медвежий слух ставит пятёрку! Шутка — нажми подсветку!',
      'Хм, лишний лайк никогда не помешает, {name}!',
      'Это секретный авторский ремикс! Но лучше жми подсвеченную.',
      'Упс, я моргнул и показалось, что всё верно! Давай ещё раз!',
      'Медведи тоже путают клавиши, {name}! Зато весело!',
    ],
    finish: [
      'Финиш! {name}, ты {beatVerb} даже мою балалайку!',
      'Ура, {name}! Я даже шутить забыл — так здорово!',
    ],
  },
  ded_moroz: {
    id: 'ded_moroz',
    name: 'Дед Мороз',
    shortName: 'Дед Мороз',
    role: 'Зимний волшебник с сердечками и снежинками',
    image: '/src/assets/images/char_ded_moroz_1798112997287.jpg',
    cardTint: '#FEE2E2',
    accentColor: '#B91C1C',
    heartColors: ['#DC2626', '#38BDF8', '#FB7185', '#FDE047'],
    hasSnowflakes: true,
    prankChance: 0,
    praise: [
      'Ого-го, {name}! Какая звонкая нота!',
      '{smart}, {name}! Замечательный лайк из Великого Устюга!',
      'Как колокольчик прозвучало, {name}!',
      'Красота, {name}! Аж снежинки заплясали!',
      '{smart}, {name}! Так и ёлочка зажжётся!',
    ],
    chordPraise: [
      'Волшебный аккорд, {name}! Настоящее чудо!',
      'Ах, как богато звучит, {name}! Похвально!',
    ],
    streakPraise: [
      '{name}, уже {streak} подряд! С меня мешок подарков!',
      'Вот это мастерство, {name}! Целых {streak} чистых нот!',
    ],
    nearMiss: [
      'Почти {hitVerb}, {name}! Совсем близенько!',
      'Рядышком, {name}, словно снежок мимо варежки!',
      'Чуть-чуть в сторону, {name}, ты справишься!',
    ],
    miss: [
      'Давай, {name}, ты сможешь! Дедушка ждёт!',
      'Не робей, {name}, попробуй ещё разок!',
      'Смелее, {name}! Посмотри на сияющую клавишу!',
      'Волшебство приходит не сразу, {name} — всё получится!',
    ],
    prank: [],
    finish: [
      'С праздником музыки, {name}! Это было чудо!',
      'Браво, {name}! За такую игру полагается самый большой подарок!',
    ],
  },
};

export const CHARACTER_LIST: CharacterProfile[] = [
  CHARACTERS.barbie,
  CHARACTERS.cheburashka,
  CHARACTERS.gena,
  CHARACTERS.masha_bear,
  CHARACTERS.funny_bear,
  CHARACTERS.ded_moroz,
];

export function formatPhrase(
  template: string,
  name: string,
  gender: UserGender = 'girl',
  streak?: number
): string {
  const isGirl = gender === 'girl';
  const fallbackName = isGirl ? 'подруга' : 'друг';
  const cleanName = name.trim() || fallbackName;

  let result = template
    .replace(/\{name\}/g, cleanName)
    .replace(/\{hitVerb\}/g, isGirl ? 'попала' : 'попал')
    .replace(/\{canVerb\}/g, isGirl ? 'смогла' : 'смог')
    .replace(/\{beatVerb\}/g, isGirl ? 'переиграла' : 'переиграл')
    .replace(/\{smart\}/g, isGirl ? 'Умница' : 'Молодец')
    .replace(/\{wizard\}/g, isGirl ? 'настоящая волшебница' : 'настоящий волшебник')
    .replace(/\{star\}/g, isGirl ? 'Настоящая звезда' : 'Настоящая суперзвезда')
    .replace(/\{pianist\}/g, isGirl ? 'прирождённая пианистка' : 'прирождённый пианист')
    .replace(/\{cool\}/g, isGirl ? 'Красотка' : 'Красавчик');

  if (typeof streak === 'number') {
    result = result.replace(/\{streak\}/g, String(streak));
  }
  return result;
}

export function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}
