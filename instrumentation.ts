import type { Server } from "node:net";

// Next is already listening when register() runs, so check the real bound addresses rather than request headers.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const { loopbackOnly, MIN_PASSWORD_LENGTH, PASSWORD_REQUIRED, PASSWORD_TOO_SHORT } = await import("./lib/http.ts");
  const password = process.env.OPENJUTSU_PASSWORD;
  // This setting lets a bundled launcher pass its length check while retaining password-free local-only use.
  const usePackageDefault = password === "use-package-default";
  if (password && !usePackageDefault) {
    if (password.length < MIN_PASSWORD_LENGTH) {
      console.error(PASSWORD_TOO_SHORT);
      process.exit(1);
    }
    return;
  }

  const { Server } = await import("node:net");
  // _getActiveHandles() is undocumented; if it ever finds no listening server, this fails closed.
  const handles = (process as unknown as { _getActiveHandles(): unknown[] })._getActiveHandles();
  const servers = handles.filter((handle): handle is Server => handle instanceof Server && handle.listening);
  const localOnly = loopbackOnly(servers.map((server) => server.address()));
  if (usePackageDefault) {
    process.env.OPENJUTSU_PASSWORD = localOnly ? "" : "openjutsu";
  } else if (!localOnly) {
    console.error(PASSWORD_REQUIRED);
    process.exit(1);
  }
}
