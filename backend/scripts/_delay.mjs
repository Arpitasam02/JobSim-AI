// Debug helper: optional delay before the first workspace query so this check
// can be started while a fix is being verified.  (Not part of any test path.)
const delay = Number(process.env.ROLES_START_DELAY_MS ?? 0);
if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
