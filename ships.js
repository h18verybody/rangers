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
    bonus: '+18% к скорости · +10% скорострельности на ходу', origin: 'Быстрый корпус · двигатель',
    description: 'Импульсный разгон: пока корабль движется быстрее 65% максимальной скорости, орудия перезаряжаются на 10% быстрее.',
    skillName: 'Импульсный разгон',
    skillDescription: 'При скорости от 65% максимальной скорострельность увеличивается на 10%.',
    lore: 'Быстрый корпус получает преимущество за счёт движения и точного удержания цели в прицеле.',
    stats: { speed: 1.18, thrust: 1.12, maxShield: 30, repairRate: 0, weaponDamage: 1, fireDelay: 1, movingFireThreshold: 0.65, movingFireDelay: 0.90, missile: false },
    shape: 'needle'
  },
  aegis: {
    id: 'aegis', name: 'Неуязвимый корпус', className: 'Защитный крейсер',
    color: '#77aaff', accent: '#e0edff', dark: '#1e365e',
    bonus: '+30 к щиту · на 10% меньше урона по щиту', origin: 'Неуязвимый корпус · генератор поля',
    description: 'Защитное поле: пока щит активен, входящий урон уменьшается на 10%, а скорость восстановления щита увеличивается на 15%.',
    skillName: 'Защитное поле',
    skillDescription: 'При активном щите входящий урон ниже на 10%, регенерация щита быстрее на 15%.',
    lore: 'Защитный крейсер дольше удерживает позицию под огнём и лучше переживает обмен залпами.',
    stats: { speed: 0.91, thrust: 0.94, maxShield: 60, repairRate: 0, shieldDamageMultiplier: 0.90, shieldRegenMultiplier: 1.15, weaponDamage: 1, fireDelay: 1, missile: false },
    shape: 'bulwark'
  },
  repair: {
    id: 'repair', name: 'Ремонтный корпус', className: 'Инженерный фрегат',
    color: '#65e2bd', accent: '#dcfff4', dark: '#174d49',
    bonus: '+0,65 HP/с · ремонт союзников рядом', origin: 'Ремонтный корпус · дроид',
    description: 'Ремонтный дрон восстанавливает корпус владельца на 0,65 HP/с и ближайших союзников на 0,5 HP/с в радиусе 250 м. Эффект поддержки не складывается.',
    skillName: 'Ремонтный дрон',
    skillDescription: 'Восстанавливает союзникам 0,5 HP/с в радиусе 250 м; несколько дронов не складывают эффект.',
    lore: 'Инженерный фрегат — поддержка группы и самостоятельное восстановление между боями.',
    stats: { speed: 0.98, thrust: 1, maxShield: 35, repairRate: 0.65, allyRepairRate: 0.5, allyRepairRadius: 250, weaponDamage: 1, fireDelay: 1, missile: false },
    shape: 'engineer'
  },
  myoplasma: {
    id: 'myoplasma', name: 'Боевой корпус', className: 'Штурмовик',
    color: '#c18aff', accent: '#f1dfff', dark: '#41285f',
    bonus: '+25% к урону · цепной плазменный разряд', origin: 'Боевой корпус · энергетическое вооружение',
    description: 'Плазменный пробой: с третьего уровня орудий основной снаряд передаёт 35% своего урона ближайшему соседнему противнику.',
    skillName: 'Плазменный пробой',
    skillDescription: 'С уровня орудий 3 основной снаряд наносит 35% урона ещё одной цели в радиусе 135 м.',
    lore: 'Штурмовик специализируется на прямом уроне и цепном поражении плотных групп противников.',
    stats: { speed: 0.98, thrust: 1, maxShield: 30, repairRate: 0, weaponDamage: 1.25, fireDelay: 0.96, chainDamageMultiplier: 0.35, chainRadius: 135, missile: false },
    shape: 'plasma'
  },
  pigamar: {
    id: 'pigamar', name: 'Пигамарный корпус', className: 'Ракетный носитель',
    color: '#ffbd70', accent: '#fff0d4', dark: '#59402a',
    bonus: 'Самонаведение · улучшенный захват цели', origin: 'Пигамарный корпус · ракеты',
    description: 'Тактический захват: ракеты сохраняют исходный высокий урон, быстрее доворачивают за целью и захватывают противников на большей дистанции.',
    skillName: 'Тактический захват',
    skillDescription: 'Самонаведение с дальностью захвата 900 м и скоростью доворота 2,9 рад/с. Пять ракет на максимальном уровне.',
    lore: 'Ракетный носитель сохраняет высокий залповый урон и надёжность попаданий по приоритетной цели.',
    stats: { speed: 0.94, thrust: 0.96, maxShield: 35, repairRate: 0, weaponDamage: 1, fireDelay: 2.25, missileDamage: 2, missileTurnRate: 2.9, missileRange: 900, missile: true },
    shape: 'bomber'
  }
};

if (typeof module !== 'undefined' && module.exports) module.exports = SHIP_TYPES;
if (typeof window !== 'undefined') window.SHIP_TYPES = SHIP_TYPES;
