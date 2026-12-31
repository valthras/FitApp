import type { Exercise, WorkoutPlan, Log } from './model'
function ex(
  name: string,
  sets: number,
  reps: [number, number],
  rest: [number, number],
  options: Partial<Exercise> = {},
): Exercise {
  return { name, sets, reps, rest, ...options }
}
export const PROGRAM: WorkoutPlan[] = [
  {
    id: 'A',
    focus: 'Upper chest & quad priority',
    short: 'Upper chest & quads',
    color: 'lime',
    exercises: [
      ex('Low-incline dumbbell press', 4, [6, 10], [120, 180], {
        cue: 'Set the bench to 15°–30°. Stretch at the bottom, pause briefly, then drive your elbows inward.',
      }),
      ex('Single-arm cable fly', 3, [10, 15], [60, 90], {
        side: 'arm',
        isolation: true,
        cue: 'Set the cable at chest height. Bring your arm slightly past your centerline.',
      }),
      ex('Barbell back squat', 3, [6, 10], [120, 180], { alternatives: ['Hack squat', 'Leg press'] }),
      ex('Lat pulldown', 3, [8, 12], [120, 120], { alternatives: ['Pull-ups'] }),
      ex('Dumbbell lateral raise', 3, [12, 15], [60, 90], {
        alternatives: ['Cable lateral raise'],
        isolation: true,
      }),
      ex('Overhead cable tricep extension', 3, [10, 14], [60, 90], { isolation: true }),
    ],
  },
  {
    id: 'B',
    focus: 'Back, posterior chain, shoulders & core',
    short: 'Back & posterior chain',
    color: 'cyan',
    exercises: [
      ex('Barbell Romanian deadlift', 3, [6, 10], [120, 180], {
        alternatives: ['Dumbbell Romanian deadlift'],
      }),
      ex('Chest-supported machine row', 3, [8, 12], [120, 120], {
        alternatives: ['Incline dumbbell row'],
      }),
      ex('Seated dumbbell shoulder press', 3, [8, 12], [120, 120], {
        alternatives: ['Machine overhead press'],
      }),
      ex('Seated leg curl', 3, [10, 14], [90, 90], {
        alternatives: ['Lying leg curl'],
        isolation: true,
      }),
      ex('Incline dumbbell curl', 3, [10, 14], [60, 90], {
        alternatives: ['Cable curl'],
        isolation: true,
      }),
      ex('Cable crunch', 3, [10, 15], [60, 90], {
        alternatives: ['Hanging leg raise'],
        isolation: true,
      }),
    ],
  },
  {
    id: 'C',
    focus: 'Mid/lower chest & full body',
    short: 'Mid/lower chest & full body',
    color: 'pink',
    exercises: [
      ex('Flat converging machine chest press', 4, [6, 10], [120, 180], {
        alternatives: ['Flat dumbbell press', 'Forward-leaning chest dip'],
        cue: 'For the dip option, use bodyweight or added load as your shoulders tolerate.',
      }),
      ex('Pec deck', 3, [10, 15], [60, 90], {
        isolation: true,
        cue: 'Control the stretch for 2–3 seconds. Hold the squeeze for one second when the pads meet.',
      }),
      ex('Seated cable row', 3, [8, 12], [120, 120], { cue: 'Use a neutral or medium grip.' }),
      ex('Bulgarian split squat', 3, [8, 10], [120, 120], {
        side: 'leg',
        alternatives: ['Walking lunge'],
      }),
      ex('Face pull', 3, [12, 15], [60, 90], {
        alternatives: ['Rear delt machine fly'],
        isolation: true,
        cue: 'Keep the movement controlled as you train your rear delts.',
      }),
      ex('Hammer curl + cable tricep pushdown', 3, [10, 14], [60, 90], {
        pair: true,
        isolation: true,
        cue: 'Perform both movements before resting. Choose two or three rounds.',
      }),
    ],
  },
]
const CORE = ex('Cable crunch', 3, [10, 15], [60, 90], {
  alternatives: ['Ab wheel rollout'],
  isolation: true,
  cue: 'Optional core work. Choose a comfortable number of controlled reps.',
})
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const METRICS = {
  calories: { name: 'Calories', unit: 'kcal', color: 'pink', icon: 'flame', range: '2,250–2,400 kcal' },
  protein: { name: 'Protein', unit: 'g', color: 'lime', icon: 'protein', range: '160–175 g' },
  carbs: { name: 'Carbs', unit: 'g', color: 'cyan', icon: 'grain', range: '220–260 g' },
  fat: { name: 'Fat', unit: 'g', color: 'orange', icon: 'drop', range: '65–75 g' },
  steps: { name: 'Steps', unit: 'steps', color: 'cyan', icon: 'shoe', range: '8,000–10,000 steps' },
} as const

export function programs(log: Log, i: number) {
  return PROGRAM[i].exercises
    .concat(i === 0 && log.core ? [CORE] : [])
    .map((e, j) => ({
      ...e,
      sets: e.pair ? log.rounds : e.sets,
      choice: log.variants[i + '-' + j] || e.name,
    }))
}
