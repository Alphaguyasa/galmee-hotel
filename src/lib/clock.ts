const CLOCK = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Addis_Ababa" });

/** The time of day in Addis Ababa, 24-hour clock ("14:05"). */
export const formatClock = (ts: string): string => CLOCK.format(new Date(ts));
