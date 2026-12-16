'use strict';

/*
 * Ship archetypes inspired by the named Akryn hulls in Space Rangers 2.
 * Numerical effects are adapted to this game's simpler real-time combat model.
 * The silhouettes and colours below are original vector interpretations.
 */
const SHIP_TYPES = {
  fast: {
    id: 'fast', name: 'Быстрый корпус', className: 'Перехватчик',
    color: '#59d8f4', accent: '#c9f8ff', dark: '#173c53',
    bonus: '+18% к скорости', origin: 'Быстрый корпус · двигатель',
    description: 'Облегчённая обшивка и форсажные каналы. Быстрее разгоняется, легче выходит из-под огня и догоняет цель.',
    lore: 'В оригинале этот акриновый корпус повышает скорость двигателя. Здесь бонус перенесён на максимальную скорость и тягу.',
    stats: { speed: 1.18, thrust: 1.12, maxShield: 30, repairRate: 0, weaponDamage: 1, fireDelay: 1, missile: false },
    shape: 'needle'
  },
  aegis: {
    id: 'aegis', name: 'Неуязвимый корпус', className: 'Защитный крейсер',
    color: '#77aaff', accent: '#e0edff', dark: '#1e365e',
    bonus: '+30 к щиту', origin: 'Неуязвимый корпус · генератор поля',
    description: 'Усиленный каркас и стабилизированный генератор поля. Принимает больше попаданий до повреждения корпуса.',
    lore: 'В оригинале корпус повышает мощность генератора защитного поля. В этой версии это увеличенная ёмкость щита.',
    stats: { speed: 0.91, thrust: 0.94, maxShield: 60, repairRate: 0, weaponDamage: 1, fireDelay: 1, missile: false },
    shape: 'bulwark'
  },
  repair: {
    id: 'repair', name: 'Ремонтный корпус', className: 'Инженерный фрегат',
    color: '#65e2bd', accent: '#dcfff4', dark: '#174d49',
    bonus: 'Базовая регенерация +0,65 HP/с', origin: 'Ремонтный корпус · дроид',
    description: 'Сервисные нанодроиды дают постоянную базовую регенерацию корпуса. Улучшения на станции дополнительно увеличивают восстановление на 0,5 HP/с за уровень.',
    lore: 'В оригинале повышает эффективность ремонтного дроида. Здесь корпус получает базовые +0,65 HP/с, а уровни станции добавляют ещё +0,5 HP/с каждый.',
    stats: { speed: 0.98, thrust: 1, maxShield: 35, repairRate: 0.65, weaponDamage: 1, fireDelay: 1, missile: false },
    shape: 'engineer'
  },
  myoplasma: {
    id: 'myoplasma', name: 'Миоплазменный корпус', className: 'Штурмовой корабль',
    color: '#c18aff', accent: '#f1dfff', dark: '#41285f',
    bonus: '+25% к урону орудий', origin: 'Миоплазменный корпус · оружие',
    description: 'Энергетические магистрали усилены миоплазменным контуром. Каждый залп наносит больше урона.',
    lore: 'В оригинале повышает мощность энергетического и осколочного оружия. В этой версии усиливает основной энергетический залп.',
    stats: { speed: 0.98, thrust: 1, maxShield: 30, repairRate: 0, weaponDamage: 1.25, fireDelay: 0.96, missile: false },
    shape: 'plasma'
  },
  pigamar: {
    id: 'pigamar', name: 'Пигамарный корпус', className: 'Ракетный носитель',
    color: '#ffbd70', accent: '#fff0d4', dark: '#59402a',
    bonus: 'Самонаводящиеся ракеты', origin: 'Пигамарный корпус · ракеты',
    description: 'Усиленные ракетные каналы и система захвата цели. Ракеты медленнее обычных снарядов, но доворачивают за противником.',
    lore: 'В оригинале повышает мощность ракетного оружия. Самонаведение — авторский игровой вариант этой ракетной специализации в «Пределе».',
    stats: { speed: 0.94, thrust: 0.96, maxShield: 35, repairRate: 0, weaponDamage: 1, fireDelay: 2.25, missile: true },
    shape: 'bomber'
  }
};

if (typeof module !== 'undefined' && module.exports) module.exports = SHIP_TYPES;
if (typeof window !== 'undefined') window.SHIP_TYPES = SHIP_TYPES;
