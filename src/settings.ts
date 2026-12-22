// settings.ts: the numbers you may want to change. They live in settings.md in the data folder,
// so both computers share them. A line that's missing, or isn't a sensible number, keeps the
// value below.

export interface Settings {
  /** The hour: minutes of work, then minutes to write what you did. */
  workFor: number;
  breakFor: number;
  /** The eye alarm: every so many minutes at the screen, look away for so many seconds. */
  eyesEvery: number;
  eyesFor: number;
  /** Minutes without a key or the mouse before you count as away from the computer. */
  awayAfter: number;
  /** Minutes at the computer with no timer before it asks if you're working... */
  askWorkingAfter: number;
  /** ...before it asks again if you ignored it, and if you said no. */
  askWorkingAgainAfter: number;
  notWorkingFor: number;
  /** Hours a free timer runs before it asks if you forgot it. */
  askForgotAfter: number;
  /** Work before this hour of the morning belongs to the day before. */
  dayStartsAt: number;
  /** How many cards fit in each column, and how many projects can be active. */
  inbox: number;
  shallow: number;
  deep: number;
  projects: number;
}

/** Each setting: its name in settings.md, its value, the smallest and largest allowed, and what it means. */
export const SETTINGS: { [K in keyof Settings]: [name: string, value: number, min: number, max: number, meaning: string] } = {
  workFor: ["work_minutes", 55, 1, 240, "minutes of work in an hour"],
  breakFor: ["break_minutes", 5, 1, 60, "minutes to rest and write what you did"],
  eyesEvery: ["eyes_every_minutes", 20, 1, 60, "minutes at the screen between eye alarms"],
  eyesFor: ["eyes_for_seconds", 20, 5, 300, "seconds to look away"],
  awayAfter: ["away_after_minutes", 5, 1, 60, "minutes without a key or the mouse before you count as away"],
  askWorkingAfter: ["ask_working_after_minutes", 10, 1, 240, "minutes at the computer with no timer before it asks"],
  askWorkingAgainAfter: ["ask_working_again_minutes", 30, 1, 1440, "minutes before it asks again, if you ignored it"],
  notWorkingFor: ["not_working_minutes", 60, 1, 1440, "minutes before it asks again, if you said no"],
  askForgotAfter: ["ask_forgot_after_hours", 24, 1, 240, "hours a free timer runs before it asks if you forgot it"],
  dayStartsAt: ["day_starts_at_hour", 4, 0, 12, "work before this hour belongs to the day before"],
  inbox: ["inbox_slots", 9, 1, 99, "cards that fit in Inbox"],
  shallow: ["shallow_slots", 4, 1, 99, "cards that fit in Shallow work"],
  deep: ["deep_slots", 3, 1, 99, "cards that fit in Deep work"],
  projects: ["active_projects", 5, 1, 20, "projects that can be active at once"],
};

export const DEFAULTS = Object.fromEntries(
  Object.entries(SETTINGS).map(([key, [, value]]) => [key, value]),
) as unknown as Settings;

/** Takes the values that make sense from what settings.md says, and the defaults for the rest. */
export function settingsFrom(values: Record<string, unknown>): Settings {
  const settings = { ...DEFAULTS };
  for (const [key, [name, , min, max]] of Object.entries(SETTINGS)) {
    const value = Number(values[name]);
    if (values[name] !== undefined && values[name] !== "" && value >= min && value <= max) {
      settings[key as keyof Settings] = value;
    }
  }
  return settings;
}
