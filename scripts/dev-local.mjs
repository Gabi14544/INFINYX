import { localStack } from "./local-stack.mjs";
const { server, origin } = await localStack();
server.printUrls();
console.log("Bóveda de pruebas con Supabase local y recuperación habilitada", origin + "/acceso?registro");
