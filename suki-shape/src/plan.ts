// Every training, nutrition and target number in the app lives here. Change the plan in this file only.

export type Area = 'legs' | 'upper' | 'cardio' | 'rest' | 'protein';
export type DayType = 'legA' | 'upperA' | 'cardio' | 'legB' | 'upperB' | 'cardioLong' | 'rest';
export type Unit = 'kg' | 'bw' | 'sec';

export interface Exercise {
  id: string;
  name: string;
  cue: string;
  sets: number;
  /** Bottom and top of the rep range (seconds for timed holds). repMax null = "max reps with good form". */
  repMin: number;
  repMax: number | null;
  unit: Unit;
  /** Starting load in kg (per hand when perHand). */
  start: number;
  /** Stepper and progression step in kg. */
  step: number;
  /** First load when progressing from bodyweight (0 kg). */
  firstLoad?: number;
  perHand?: boolean;
  perLeg?: boolean;
  /** Weight is optional (e.g. crunch holding a plate). */
  optionalLoad?: boolean;
  /** Exercise id to use instead when the machine is busy or feels awkward. */
  swap?: string;
  /** Main lift shown in the strength chart. */
  main?: boolean;
  note?: (week: number) => string | null;
}

export const PLAN_WEEKS = 26;
export const DELOAD_WEEKS = [8, 16];
export const ACCESSORY_FROM_WEEK = 13;
export const INBODY_WEEKS = [8, 16, 24];
export const MEASURE_EVERY_DAYS = 14;
export const PHOTO_EVERY_DAYS = 28;
export const REST_SECONDS = 90;

export const EXERCISES: Record<string, Exercise> = {
  squat: {
    id: 'squat', name: 'Squat cầm tạ đơn', main: true,
    cue: 'Ôm tạ sát ngực, ngồi xuống như ngồi ghế, gối hướng theo mũi chân. Đạp cả bàn chân để đứng lên.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 8, step: 1,
  },
  splitSquat: {
    id: 'splitSquat', name: 'Split squat', main: true, perLeg: true, perHand: true,
    cue: 'Một chân trước một chân sau, hạ gối sau thẳng xuống sàn. Thân hơi đổ về trước để mông làm việc.',
    sets: 3, repMin: 8, repMax: 10, unit: 'kg', start: 0, step: 0.5, firstLoad: 3,
  },
  rdl: {
    id: 'rdl', name: 'Romanian deadlift', main: true, perHand: true,
    cue: 'Đẩy hông ra sau, tạ trượt sát đùi, lưng thẳng. Dừng khi thấy căng đùi sau rồi siết mông đứng lên.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 8, step: 1,
  },
  hipThrust: {
    id: 'hipThrust', name: 'Hip thrust', main: true,
    cue: 'Lưng trên tựa ghế, cằm hơi cúi. Đẩy hông lên đến khi thân thẳng, giữ siết mông 1 giây.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 12, step: 1,
    note: (w) => (w >= 9 ? 'Nếu tạ đơn đã nhẹ, tuần này thử tạ đòn (barbell).' : null),
  },
  plank: {
    id: 'plank', name: 'Plank',
    cue: 'Khuỷu tay dưới vai, siết bụng và mông, người thẳng một đường. Thở đều, đừng nín thở.',
    sets: 3, repMin: 30, repMax: 45, unit: 'sec', start: 0, step: 0,
  },
  latPulldown: {
    id: 'latPulldown', name: 'Lat pulldown', main: true, swap: 'oneArmRow',
    cue: 'Ngực ưỡn nhẹ, kéo thanh về xương quai xanh bằng khuỷu tay. Vai hạ xuống, không nhún vai.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 20, step: 1,
  },
  seatedRow: {
    id: 'seatedRow', name: 'Seated row', main: true, swap: 'chestRow',
    cue: 'Ngồi thẳng, kéo tay cầm về rốn, ép hai bả vai lại. Thả ra chậm, đừng ngả người ra sau.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 20, step: 1,
  },
  pushup: {
    id: 'pushup', name: 'Hít đất tay cao',
    cue: 'Tay đặt lên ghế hoặc bục, người thẳng từ đầu đến gót. Hạ ngực chạm mép ghế rồi đẩy lên.',
    sets: 3, repMin: 6, repMax: null, unit: 'bw', start: 0, step: 0,
  },
  shoulderPress: {
    id: 'shoulderPress', name: 'Đẩy vai tạ đơn', main: true, perHand: true,
    cue: 'Ngồi tựa lưng, tạ ngang tai. Đẩy thẳng lên, không ưỡn lưng. Hạ chậm về ngang tai.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 4, step: 0.5,
  },
  crunch: {
    id: 'crunch', name: 'Crunch', optionalLoad: true,
    cue: 'Nằm co gối, cuộn vai lên khỏi sàn bằng bụng, không kéo cổ. Muốn khó hơn thì ôm đĩa tạ.',
    sets: 3, repMin: 12, repMax: 15, unit: 'kg', start: 0, step: 1, firstLoad: 2.5,
  },
  hipAbduction: {
    id: 'hipAbduction', name: 'Máy dạng hông', swap: 'sideLegRaise',
    cue: 'Ngồi hơi đổ người về trước, đẩy gối ra ngoài, giữ 1 giây rồi thả chậm.',
    sets: 3, repMin: 15, repMax: 20, unit: 'kg', start: 20, step: 1,
  },
  lateralRaise: {
    id: 'lateralRaise', name: 'Dang tay ngang', perHand: true,
    cue: 'Tay hơi cong, nâng tạ sang hai bên đến ngang vai. Dẫn bằng khuỷu tay, không vung.',
    sets: 3, repMin: 12, repMax: 15, unit: 'kg', start: 2, step: 0.5,
  },
  // Swaps for "Ngại máy?"
  oneArmRow: {
    id: 'oneArmRow', name: 'Chèo tạ đơn một tay', perHand: true,
    cue: 'Một tay một gối chống ghế, lưng phẳng. Kéo tạ về hông, ép bả vai.',
    sets: 4, repMin: 10, repMax: 12, unit: 'kg', start: 8, step: 1,
  },
  chestRow: {
    id: 'chestRow', name: 'Chèo tạ đơn tựa ghế dốc', perHand: true,
    cue: 'Nằm sấp trên ghế dốc, kéo hai tạ về hông, ép bả vai. Ngực luôn chạm ghế.',
    sets: 3, repMin: 10, repMax: 12, unit: 'kg', start: 6, step: 1,
  },
  sideLegRaise: {
    id: 'sideLegRaise', name: 'Nằm nghiêng nâng chân',
    cue: 'Nằm nghiêng, chân trên thẳng, nâng lên chậm, mũi chân hơi chúc xuống. Giữ 1 giây ở trên.',
    sets: 3, repMin: 15, repMax: 20, unit: 'bw', start: 0, step: 0,
  },
};

export const MAIN_LIFTS = ['squat', 'splitSquat', 'rdl', 'hipThrust', 'latPulldown', 'seatedRow', 'shoulderPress'];

export interface DayPlan {
  type: DayType;
  area: Area;
  name: string;
  short: string;
  exercises: string[];
  accessory?: string;
  /** Cardio after lifting or as the day's main task. */
  cardio?: { minutes: number; kinds: string[]; label: string };
}

export const DAY_PLANS: Record<DayType, DayPlan> = {
  legA: {
    type: 'legA', area: 'legs', name: 'Chân A', short: 'Chân A',
    exercises: ['squat', 'rdl', 'hipThrust', 'plank'], accessory: 'hipAbduction',
  },
  upperA: {
    type: 'upperA', area: 'upper', name: 'Thân trên A', short: 'Trên A',
    exercises: ['latPulldown', 'pushup', 'shoulderPress', 'crunch'], accessory: 'lateralRaise',
    cardio: { minutes: 15, kinds: ['Đi bộ dốc'], label: 'Đi bộ dốc 15 phút' },
  },
  cardio: {
    type: 'cardio', area: 'cardio', name: 'Bơi hoặc cầu lông', short: 'Cardio',
    exercises: [],
    cardio: { minutes: 35, kinds: ['Bơi ếch', 'Cầu lông'], label: '30–40 phút, nhẹ nhàng vừa sức' },
  },
  legB: {
    type: 'legB', area: 'legs', name: 'Chân B', short: 'Chân B',
    exercises: ['splitSquat', 'rdl', 'hipThrust', 'plank'], accessory: 'hipAbduction',
  },
  upperB: {
    type: 'upperB', area: 'upper', name: 'Thân trên B', short: 'Trên B',
    exercises: ['seatedRow', 'pushup', 'shoulderPress', 'crunch'], accessory: 'lateralRaise',
    cardio: { minutes: 15, kinds: ['Đi bộ dốc'], label: 'Đi bộ dốc 15 phút' },
  },
  cardioLong: {
    type: 'cardioLong', area: 'cardio', name: 'Đi bộ dốc hoặc bơi', short: 'Cardio',
    exercises: [],
    cardio: { minutes: 30, kinds: ['Đi bộ dốc', 'Bơi ếch', 'Cầu lông'], label: '25–30 phút đi bộ dốc, hoặc bơi, cầu lông' },
  },
  rest: {
    type: 'rest', area: 'rest', name: 'Nghỉ hẳn', short: 'Nghỉ', exercises: [],
  },
};

/** Index 0 = Monday. */
export const WEEK_SCHEDULE: DayType[] = ['legA', 'upperA', 'cardio', 'legB', 'upperB', 'cardioLong', 'rest'];
export const STRENGTH_TYPES: DayType[] = ['legA', 'upperA', 'legB', 'upperB'];
export const PLANNED_PER_WEEK = WEEK_SCHEDULE.filter((t) => t !== 'rest').length; // 6

export const TARGETS = {
  proteinMin: 100,
  proteinMax: 110,
  waterMl: 2250,
  waterStep: 250,
  steps: 8000,
  sleepH: 8,
  sleepMinH: 7,
  bedtime: '21:30',
  kcalText: '~1.800–1.900 kcal',
  kcalFloor: 1600,
};

export interface ProteinChip { id: string; label: string; g: number }

export const PROTEIN_CHIPS: ProteinChip[] = [
  { id: 'egg', label: 'Trứng', g: 6 },
  { id: 'chicken', label: 'Ức gà 100 g', g: 30 },
  { id: 'meat', label: 'Thịt/cá 100 g', g: 22 },
  { id: 'milk', label: 'Sữa hộp', g: 6 },
  { id: 'yogurt', label: 'Sữa chua Hy Lạp', g: 10 },
  { id: 'tofu', label: 'Đậu phụ 100 g', g: 8 },
  { id: 'whey', label: 'Whey 1 muỗng', g: 24 },
];

export const SAMPLE_MENU = [
  { meal: 'Sáng', food: 'Bánh mì trứng + 1 hộp sữa' },
  { meal: 'Trưa', food: 'Cơm + gà, cá hoặc thịt 150 g + rau' },
  { meal: 'Trước tập', food: 'Chuối + sữa chua' },
  { meal: 'Tối', food: 'Cơm + đậu phụ hoặc cá + canh rau' },
];

export interface InBody { date: string; weight: number; smm: number; bfm: number; pbf: number; visceral: number; whr?: number; bmr?: number }

export const BASELINE: InBody & { height: number } = {
  date: '2026-11-30', height: 164, weight: 60.1, smm: 21.8, bfm: 19.6, pbf: 32.6, visceral: 8, whr: 0.8, bmr: 1245,
};

/** Numeric body-composition targets used by the progress tiles. */
export const BODY_TARGETS = { pbf: 27, pbfRange: [26, 28], smmGain: 2.5, smmRange: [2, 3] };

export const DEFAULT_GOALS = {
  items: ['Chân săn, có shape', 'Mông căng tròn', 'Bụng nhỏ, có line nhẹ', 'Line lưng', 'Vai tay có cơ'],
  pbfTarget: '26–28%',
  smmGain: '+2–3 kg',
};

export const CARDIO_KINDS = ['Đi bộ dốc', 'Bơi ếch', 'Cầu lông'];
