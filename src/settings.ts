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

/** Reads settings.md. A line that makes no sense keeps the usual value, and is reported. */
export function settingsFrom(text: string): { settings: Settings; problems: { line: number; text: string }[] } {
  const settings = { ...DEFAULTS };
  const problems: { line: number; text: string }[] = [];
  text.split(/\r?\n/).forEach((line, i) => {
    const m = /^\s*(?:[-*+]\s+)?([a-z]+(?:_[a-z]+)*)\s*:\s*(\S+)/i.exec(line);
    const found = m && Object.entries(SETTINGS).find(([, [name]]) => name === m[1]!.toLowerCase());
    if (!m || !found) return;
    const [key, [, , min, max]] = found;
    const value = Number(m[2]);
    if (value >= min && value <= max) settings[key as keyof Settings] = value;
    else problems.push({ line: i + 1, text: line.trim() });
  });
  return { settings, problems };
}

/** settings.md as it's first written. */
export const SETTINGS_FILE = `# Settings

Change a number, and the tracker sees it within seconds. Both computers share this file.

${Object.values(SETTINGS).map(([name, value, min, max, meaning]) => `- ${name}: ${value}\n  ${meaning[0]!.toUpperCase()}${meaning.slice(1)}. From ${min} to ${max}.`).join("\n")}
`;
