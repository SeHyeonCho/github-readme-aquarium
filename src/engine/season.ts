// Which season the tank is in. Pure: today's date (already in the widget's time zone) and the zone itself.
export type Season = 'spring' | 'summer' | 'autumn' | 'winter';
export const SEASONS: readonly Season[] = ['spring', 'summer', 'autumn', 'winter'];

/** Zones in the temperate south, where the seasons are half a year apart. No zone (UTC) reads as the north. */
const SOUTH = new RegExp('^(?:Australia/|Antarctica/|Chile/|NZ|Brazil/(?:East|West)|Pacific/(?:Auckland|Chatham|Norfolk)|Atlantic/Stanley|'
  + 'Africa/(?:Johannesburg|Maseru|Mbabane|Windhoek|Gaborone|Maputo|Harare)|Indian/(?:Mauritius|Reunion|Antananarivo)|'
  + 'America/(?:Argentina/|Buenos_Aires|Sao_Paulo|Campo_Grande|Montevideo|Asuncion|Santiago|Punta_Arenas|Coyhaique))', 'i');
export const isSouthern = (tz: string): boolean => SOUTH.test(tz);

/** Months 3-5 are spring, 6-8 summer, 9-11 autumn and 12-2 winter in the north. */
export function seasonOf(ymd: string, tz: string): Season {
  const m = Number(ymd.slice(5, 7));
  const q = Math.floor(((m + 9) % 12) / 3);          // March = 0
  return SEASONS[(q + (isSouthern(tz) ? 2 : 0)) % 4];
}
