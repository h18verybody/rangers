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
    bonus: '+18% скорость · +12% тяга · −10% интервал выстрела при скорости ≥65%', origin: 'Быстрый корпус · двигатель',
    description: 'Импульсный разгон: максимальная скорость выше на 18%, тяга — на 12%. При текущей скорости не ниже 65% от максимальной интервал между выстрелами сокращается на 10% (примерно +11,1% выстрелов в секунду).',
    skillName: 'Импульсный разгон',
    skillDescription: '+18% максимальной скорости и +12% тяги. При скорости ≥65% от текущего максимума интервал выстрела ×0,90: примерно +11,1% выстрелов/с.',
    lore: 'Быстрый корпус получает преимущество за счёт движения и точного удержания цели в прицеле.',
    stats: { speed: 1.18, thrust: 1.12, maxShield: 30, repairRate: 0, weaponDamage: 1, fireDelay: 1, movingFireThreshold: 0.65, movingFireDelay: 0.90, missile: false },
    shape: 'needle'
  },
  aegis: {
    id: 'aegis', name: 'Неуязвимый корпус', className: 'Защитный крейсер',
    color: '#77aaff', accent: '#e0edff', dark: '#1e365e',
    bonus: 'ДРОБОВИК · 5–9 дробин · −9% скорость · щит 60', origin: 'Неуязвимый корпус · генератор поля',
    description: 'Защитное поле и дробовик: каждый залп выпускает 5–9 дробин широким веером на короткой дистанции. Максимальный щит — 60 ед.; скорость ниже на 9%, тяга — на 6%. Пока щит больше нуля, входящий урон уменьшается на 10%; регенерация щита ускорена на 15%.',
    skillName: 'Защитное поле',
    skillDescription: '−9% скорость, −6% тяга. Дробовик выпускает 5–9 дробин веером; урон залпа сосредоточен на близкой дистанции. Щит 60, входящий урон по щиту ×0,90, регенерация ×1,15.',
    lore: 'Защитный крейсер выдерживает сближение и раскрывает мощь дробовика в упор.',
    stats: { speed: 0.91, thrust: 0.94, maxShield: 60, repairRate: 0, shieldDamageMultiplier: 0.90, shieldRegenMultiplier: 1.15, weaponDamage: 1, fireDelay: 1, weaponStyle: 'shotgun', missile: false },
    shape: 'bulwark'
  },
  repair: {
    id: 'repair', name: 'Ремонтный корпус', className: 'Инженерный фрегат',
    color: '#65e2bd', accent: '#dcfff4', dark: '#174d49',
    bonus: '−2% скорость · +0,65 HP/с себе · +0,5 HP/с союзникам (250 м)', origin: 'Ремонтный корпус · дроид',
    description: 'Пассивный ремонт: скорость ниже на 2%. Владелец восстанавливает 0,65 HP/с после 2,6 секунды без полученного урона. Союзники в радиусе 250 м получают 0,5 HP/с; несколько ремонтных фрегатов не складывают поддержку — действует сильнейший источник.',
    skillName: 'Ремонтный дрон',
    skillDescription: '−2% скорость. Себе: 0,65 HP/с после 2,6 с без урона. Союзникам: 0,5 HP/с в радиусе 250 м без задержки; эффекты разных инженеров не складываются.',
    lore: 'Инженерный фрегат — поддержка группы и самостоятельное восстановление между боями.',
    stats: { speed: 0.98, thrust: 1, maxShield: 35, repairRate: 0.65, allyRepairRate: 0.5, allyRepairRadius: 250, weaponDamage: 1, fireDelay: 1, missile: false },
    shape: 'engineer'
  },
  myoplasma: {
    id: 'myoplasma', name: 'Боевой корпус', className: 'Штурмовик',
    color: '#c18aff', accent: '#f1dfff', dark: '#41285f',
    bonus: '−2% скорость · +25% урон · −4% интервал выстрела · цепь 35% с ур. 3', origin: 'Боевой корпус · энергетическое вооружение',
    description: 'Плазменный пробой: скорость ниже на 2%, интервал выстрела сокращён на 4%, прямой урон орудий увеличен на 25%. С 3-го уровня попадание основного плазменного снаряда передаёт 35% его урона одной дополнительной цели в радиусе 135 м; цепь срабатывает один раз за выстрел.',
    skillName: 'Плазменный пробой',
    skillDescription: '−2% скорость; интервал выстрела ×0,96; прямой урон ×1,25. С уровня орудий 3 основное попадание наносит ещё 35% своего урона одной цели в радиусе 135 м (один переход цепи).',
    lore: 'Штурмовик специализируется на прямом уроне и цепном поражении плотных групп противников.',
    stats: { speed: 0.98, thrust: 1, maxShield: 30, repairRate: 0, weaponDamage: 1.25, fireDelay: 0.96, chainDamageMultiplier: 0.35, chainRadius: 135, missile: false },
    shape: 'plasma'
  },
  pigamar: {
    id: 'pigamar', name: 'Пигамарный корпус', className: 'Ракетный носитель',
    color: '#ffbd70', accent: '#fff0d4', dark: '#59402a',
    bonus: '−6% скорость · −4% тяга · 2 урона/ракету · до 5 в залпе · захват 900 м', origin: 'Пигамарный корпус · ракеты',
    description: 'Тактический захват: скорость ниже на 6%, тяга — на 4%, а интервал перезарядки в 2,25 раза длиннее стандартного. Каждая ракета наносит 2 базовых единицы урона, захватывает цель до 900 м и доворачивает со скоростью 2,9 рад/с. Число ракет в залпе равно уровню орудий: от одной до пяти.',
    skillName: 'Тактический захват',
    skillDescription: '−6% скорость, −4% тяга; интервал перезарядки ×2,25. Каждая ракета: 2 базовых урона, захват до 900 м, доворот 2,9 рад/с. Орудия ур. 1–5 выпускают 1–5 ракет за залп.',
    lore: 'Ракетный носитель сохраняет высокий залповый урон и надёжность попаданий по приоритетной цели.',
    stats: { speed: 0.94, thrust: 0.96, maxShield: 35, repairRate: 0, weaponDamage: 1, fireDelay: 2.25, missileDamage: 2, missileTurnRate: 2.9, missileRange: 900, missile: true },
    shape: 'bomber'
  }
};

if (typeof module !== 'undefined' && module.exports) module.exports = SHIP_TYPES;
if (typeof window !== 'undefined') window.SHIP_TYPES = SHIP_TYPES;
