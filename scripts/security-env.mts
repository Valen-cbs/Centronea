// Se comparte entre el build y la verificación de producción. Nunca imprime valores.
export function assertServerOnlySecrets(env: NodeJS.ProcessEnv) {
  const exposed = Object.keys(env).filter(key => /^VITE_/i.test(key) &&
    /(?:SECRET|PASSWORD|DATABASE|TOKEN|API_KEY|PRIVATE_KEY|ACCESS_KEY|HMAC_KEY)/i.test(key) && env[key]);
  if (exposed.length) {
    throw new Error(`Variables sensibles con prefijo público: ${exposed.join(', ')}. Usá variables exclusivas del servidor.`);
  }
}
