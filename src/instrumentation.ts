// Runs once when the server starts. Vercel's servers use UTC, which would shift every appointment
// time, so the app uses the agency's own time zone.
export function register() {
  process.env.TZ = process.env.APP_TIMEZONE || "Asia/Colombo";
}
