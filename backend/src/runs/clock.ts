import type { CityRun } from "../city/client.ts";

const CITY_OFFSET_MS = 6 * 60 * 60_000;

/** The date in the city, such as 2027-01-01. */
export function cityDay(date: Date): string {
  return new Date(date.getTime() + CITY_OFFSET_MS).toISOString().slice(0, 10);
}

/** The time of day in the city, such as 23:30. */
export function cityTimeOfDay(date: Date): string {
  return new Date(date.getTime() + CITY_OFFSET_MS).toISOString().slice(11, 16);
}

/** Knows what time it is in the city without asking each time. */
export class CityClock {
  readonly endsAt: Date;
  readonly secondsPerMinute: number;
  #cityAtStart: number;
  #realAtStart: number;

  private constructor(at: Date, endsAt: Date, secondsPerMinute: number) {
    this.#cityAtStart = at.getTime();
    this.#realAtStart = Date.now();
    this.endsAt = endsAt;
    this.secondsPerMinute = secondsPerMinute;
  }

  static async read(city: CityRun, secondsPerMinute: number): Promise<CityClock> {
    const status = await city.status();
    return new CityClock(new Date(status.at), new Date(status.ends_at), secondsPerMinute);
  }

  now(): Date {
    return new Date(this.#cityAtStart + ((Date.now() - this.#realAtStart) * 60) / this.secondsPerMinute);
  }

  minutesLeft(): number {
    return (this.endsAt.getTime() - this.now().getTime()) / 60_000;
  }

  /** When something in the city happens, in our own time. */
  toRealTime(city: Date): Date {
    return new Date(this.#realAtStart + ((city.getTime() - this.#cityAtStart) * this.secondsPerMinute) / 60);
  }
}
