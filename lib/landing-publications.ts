// Use the first publication timestamp and a rolling 168 hours, independent of local time.
export function landingPublicationWindow() {
  const now = Date.now();
  return {
    start: new Date(now - 7 * 86_400_000).toISOString(),
    end: new Date(now).toISOString(),
  };
}
